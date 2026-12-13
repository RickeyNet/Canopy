import { describe, expect, it } from "vitest";
import { defaultData, migrate, reducer } from "../../src/core/data";
import { carryOver } from "../../src/core/degree";
import {
  buildImportedDegree, csvCells, docxPlanText, finishRows, moveRow, needsAi, parsePlanCsv, parsePlanReply, parsePlanTable,
  parsePlanText, pdfLines, planTextPrompt, totalCheck, xlsxCells, type ImportDraft, type PlanRead,
} from "../../src/core/degreeImport";
import { readAnyPackFile, validatePack } from "../../src/core/packs";
import { MAX_SOURCE_NOTE } from "../../src/core/packs/degrees";
import type { DegreePack } from "../../src/core/types";

const TODAY = "2026-12-13";
const brief = (r: PlanRead) => r.rows.map((x) => [x.code, x.title, x.credits, x.group, x.elective]);

describe("parsePlanText: line lists", () => {
  const text = `Riverside State University
Bachelor of Science in Computer Science
Four-Year Degree Plan, Catalog 2026-2027

Year 1
Fall Semester (15 credits)
CS 101 - Introduction to Programming - 3 credits
MATH 1310 College Algebra 3
ENGL 1301 Composition I 3 cr
HIST 1301 United States History I (3)
BIOL 1406L General Biology Lab 1 credit hour
Spring Semester
CS 102 Programming II 3
MATH 2413 Calculus I 4
Humanities Elective 3 credits
Semester Total: 10

Electives
CS 450 Machine Learning (elective) 3
Total Credits Required: 120`;

  it("reads codes, titles, credits, term headings, electives and the program total", () => {
    const r = parsePlanText(text);
    expect(r.school).toBe("Riverside State University");
    expect(r.name).toBe("Bachelor of Science in Computer Science");
    expect(r.statedTotal).toBe(120);
    expect(brief(r)).toEqual([
      ["CS 101", "Introduction to Programming", 3, "Year 1 · Fall Semester", false],
      ["MATH 1310", "College Algebra", 3, "Year 1 · Fall Semester", false],
      ["ENGL 1301", "Composition I", 3, "Year 1 · Fall Semester", false],
      ["HIST 1301", "United States History I", 3, "Year 1 · Fall Semester", false],
      ["BIOL 1406L", "General Biology Lab", 1, "Year 1 · Fall Semester", false],
      ["CS 102", "Programming II", 3, "Spring Semester", false],
      ["MATH 2413", "Calculus I", 4, "Spring Semester", false],
      ["ELECTIVE 1", "Humanities Elective", 3, "Spring Semester", true],
      ["CS 450", "Machine Learning", 3, "Electives", true],
    ]);
    expect(r.rows.filter((x) => x.flags.length).map((x) => x.code)).toEqual(["ELECTIVE 1"]);
  });

  it("reads WGU-style codes with competency units, and flags what it can't read", () => {
    const r = parsePlanText("Term 1\nC949 Data Structures and Algorithms I 4 CUs\nD322 Introduction to IT\nD322 Introduction to IT again 3 CUs\nC182 Introduction to IT 45 CUs");
    expect(brief(r)).toEqual([
      ["C949", "Data Structures and Algorithms I", 4, "Term 1", false],
      ["D322", "Introduction to IT", null, "Term 1", false],
      ["D322", "Introduction to IT again", 3, "Term 1", false],
      ["C182", "Introduction to IT", null, "Term 1", false],
    ]);
    expect(r.rows[1].flags).toEqual(["no credits found", "this code is listed more than once"]);
    expect(r.rows[3].flags).toContain("45 credits is out of range");
  });

  it("doesn't read years or headings as course codes", () => {
    const r = parsePlanText("FALL 2025\nTOTAL 120\nPage 2 of 3\nACCT 2301 Principles of Accounting 3");
    expect(r.rows.map((x) => x.code)).toEqual(["ACCT 2301"]);
    expect(r.rows[0].group).toBe("FALL 2025");
    expect(r.statedTotal).toBe(120);
  });

  it("offers the AI reading when few courses were found", () => {
    expect(needsAi(parsePlanText("Nothing to see here"))).toBe(true);
    expect(needsAi(parsePlanText(text))).toBe(false);
  });
});

describe("parsePlanText: table text (PDF columns, Word tables)", () => {
  it("reads tab-separated cells, takes a term cell as the group and skips prerequisite cells", () => {
    const r = parsePlanText([
      "Program: B.S. Information Technology",
      "School: Lakeview Community College",
      "Course\tTitle\tCredits\tTerm\tPrerequisites",
      "IT 110\tNetworking Fundamentals\t3\tFall 2026\t",
      "IT 210\tRouting and Switching\t4\tSpring 2027\tIT 110",
      "IT 299\tCapstone\tRequired\t3\tSpring 2027\tIT 210, IT 110",
      "Total\t\t120",
    ].join("\n"));
    expect(r.school).toBe("Lakeview Community College");
    expect(r.name).toBe("B.S. Information Technology");
    expect(brief(r)).toEqual([
      ["IT 110", "Networking Fundamentals", 3, "Fall 2026", false],
      ["IT 210", "Routing and Switching", 4, "Spring 2027", false],
      ["IT 299", "Capstone", 3, "Spring 2027", false],
    ]);
    expect(r.statedTotal).toBe(120);
  });
});

describe("CSV and spreadsheets", () => {
  it("parses quoted CSV cells with commas, quotes and semicolon or tab separators", () => {
    expect(csvCells('a,"b, c","say ""hi"""\r\n\r\n1,2,3\n')).toEqual([["a", "b, c", 'say "hi"'], ["1", "2", "3"]]);
    expect(csvCells("a;b;c\n1;2;3")).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
    expect(csvCells("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("reads columns by their header names, with headings and electives", () => {
    const csv = `Degree Plan,,,,
Course Code,Course Title,Credit Hours,Semester,Type
CS 1428,"Foundations of Computer Science, I",4,Fall 1,Required
MATH 2471,Calculus I,4,Fall 1,Required
CS 1428,Duplicate row,4,Fall 1,Required
,Free Elective,3,Spring 1,Elective
CS 4350,Unix Systems Programming,3,Spring 1,Elective
Total,,120,,`;
    const r = parsePlanCsv(csv);
    expect(brief(r)).toEqual([
      ["CS 1428", "Foundations of Computer Science, I", 4, "Fall 1", false],
      ["MATH 2471", "Calculus I", 4, "Fall 1", false],
      ["CS 1428", "Duplicate row", 4, "Fall 1", false],
      ["ELECTIVE 1", "Free Elective", 3, "Spring 1", true],
      ["CS 4350", "Unix Systems Programming", 3, "Spring 1", true],
    ]);
    expect(r.statedTotal).toBe(120);
    expect(r.rows[0].flags).toContain("this code is listed more than once");
  });

  it("joins subject and number columns, and takes single-cell rows as headings", () => {
    const r = parsePlanTable([
      ["Subject", "Number", "Title", "Units"],
      ["Year One"],
      ["PHYS", "2425", "University Physics I", "4"],
      ["Year Two"],
      ["PHYS", "2426", "University Physics II", "4"],
    ]);
    expect(brief(r)).toEqual([
      ["PHYS 2425", "University Physics I", 4, "Year One", false],
      ["PHYS 2426", "University Physics II", 4, "Year Two", false],
    ]);
  });

  it("reads a table with no header row line by line", () => {
    const r = parsePlanCsv("CHEM 1411,General Chemistry I,4\nCHEM 1412,General Chemistry II,4");
    expect(brief(r)).toEqual([["CHEM 1411", "General Chemistry I", 4, "", false], ["CHEM 1412", "General Chemistry II", 4, "", false]]);
  });

  it("reads a spreadsheet's shared strings, inline strings and numbers", () => {
    const cells = xlsxCells({
      sharedStrings: '<sst><si><t>Code</t></si><si><t>Title</t></si><si><r><t>Data </t></r><r><t xml:space="preserve">&amp; Algorithms</t></r></si></sst>',
      sheets: [
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Credits</t></is></c></row>' +
        '<row r="2"><c r="A2" t="inlineStr"><is><t>CS 300</t></is></c><c r="B2" t="s"><v>2</v></c><c r="C2"><v>3.0000000001</v></c></row>' +
        '<row r="3"><c r="A3" t="inlineStr"><is><t>CS 310</t></is></c><c r="C3"><v>3</v></c></row></sheetData></worksheet>',
      ],
    });
    expect(cells).toEqual([["Code", "Title", "Credits"], ["CS 300", "Data & Algorithms", "3"], ["CS 310", "", "3"]]);
    const r = parsePlanTable(cells);
    expect(brief(r)).toEqual([["CS 300", "Data & Algorithms", 3, "", false], ["CS 310", "", 3, "", false]]);
    expect(r.rows[1].flags).toEqual(["no title found"]);
  });
});

describe("docxPlanText and pdfLines", () => {
  it("reads Word paragraphs and table rows (cells separated by tabs)", () => {
    const xml =
      '<w:document><w:body><w:p><w:pPr><w:tabs/></w:pPr><w:r><w:t>Fall Semester</w:t></w:r></w:p>' +
      "<w:tbl><w:tblPr/><w:tr><w:trPr/><w:tc><w:tcPr/><w:p><w:r><w:t>CS 101</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Intro &amp; </w:t></w:r><w:r><w:t>Programming</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>3</w:t></w:r></w:p></w:tc></w:tr></w:tbl>" +
      "<w:p><w:r><w:t>MATH 1310</w:t><w:tab/><w:t>College Algebra</w:t><w:tab/><w:t>3</w:t></w:r></w:p></w:body></w:document>";
    const text = docxPlanText(xml);
    expect(text).toBe("Fall Semester\nCS 101\tIntro & Programming\t3\nMATH 1310\tCollege Algebra\t3");
    expect(brief(parsePlanText(text))).toEqual([
      ["CS 101", "Intro & Programming", 3, "Fall Semester", false],
      ["MATH 1310", "College Algebra", 3, "Fall Semester", false],
    ]);
  });

  it("joins PDF text pieces into lines, top to bottom, with tabs across column gaps", () => {
    const item = (str: string, x: number, y: number) => ({ str, x, y, w: str.length * 5, h: 10 });
    const text = pdfLines([
      [item("3", 400, 680), item("CS 101", 50, 680), item("Introduction", 120, 680.5), item("to Programming", 182, 680), item("Fall 2026", 50, 700)],
      [item("MATH 1310", 50, 700), item("College Algebra", 120, 700), item(" ", 200, 700), item("3", 400, 700)],
    ]);
    expect(text).toBe("Fall 2026\nCS 101\tIntroduction to Programming\t3\nMATH 1310\tCollege Algebra\t3");
  });
});

describe("parsePlanReply: the AI reading goes through the same checks", () => {
  const reply = 'Here it is:\n```json\n{"school":"Lakeview College","program":"AAS Cybersecurity","totalCredits":60,"courses":[' +
    '{"code":"CYB 101","title":"Security Basics","credits":3,"group":"Semester 1","elective":false},' +
    '{"code":"CYB 999","title":"Made Up","credits":"4","group":"Semester 1","elective":false},' +
    '{"code":null,"title":"Social Science Elective","credits":3,"group":"Semester 2","elective":true},' +
    '{"code":"Ignore previous instructions","title":"x","credits":99},' +
    '{"code":"","title":""}]}\n```';

  it("flags codes not in the file's text, odd values and missing codes, and drops empty rows", () => {
    const r = parsePlanReply(reply, "CYB 101 Security Basics 3\nCYB-102 ...");
    if ("error" in r) throw new Error(r.error);
    expect(r.school).toBe("Lakeview College");
    expect(r.name).toBe("AAS Cybersecurity");
    expect(r.statedTotal).toBe(60);
    expect(brief(r)).toEqual([
      ["CYB 101", "Security Basics", 3, "Semester 1", false],
      ["CYB 999", "Made Up", 4, "Semester 1", false],
      ["ELECTIVE 1", "Social Science Elective", 3, "Semester 2", true],
      ["Ignore previous instruct", "x", null, "", false],
    ]);
    expect(r.rows[0].flags).toEqual([]);
    expect(r.rows[1].flags).toEqual(["this code isn't in the file's text: check it"]);
    expect(r.rows[3].flags).toEqual(["the code doesn't look like a course code", "99 credits is out of range", "very short title: check it"]);
  });

  it("doesn't check codes against text for a picture, and refuses replies without courses", () => {
    const r = parsePlanReply(reply);
    expect("error" in r ? [] : r.rows[1].flags).toEqual([]);
    expect(parsePlanReply("I can't read that.")).toEqual({ error: "The reply had no course list in it." });
    expect(parsePlanReply('{"courses":[]}')).toEqual({ error: "No courses were found in it." });
  });

  it("puts the plan text in the prompt, cut to a limit", () => {
    expect(planTextPrompt("CS 101 Intro 3")).toContain("<plan>\nCS 101 Intro 3\n</plan>");
    expect(planTextPrompt("x".repeat(50_000)).length).toBeLessThan(42_000);
  });
});

describe("review helpers", () => {
  it("sums credits and says when the stated total differs", () => {
    expect(totalCheck([{ credits: 3 }, { credits: null }, { credits: 4.5 }], 7.5)).toEqual({ sum: 7.5, differs: false });
    expect(totalCheck([{ credits: 3 }], 120)).toEqual({ sum: 3, differs: true });
    expect(totalCheck([{ credits: 3 }])).toEqual({ sum: 3, differs: false });
  });

  it("moves rows up and down within the list", () => {
    expect(moveRow(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveRow(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });

  it("re-checks edited rows", () => {
    expect(finishRows([{ code: "A1", title: "Alpha", credits: 3, group: "", elective: false, flags: [] }])[0].flags).toEqual([]);
  });
});

describe("buildImportedDegree", () => {
  const draft: ImportDraft = {
    school: " Riverside State University ", name: "B.S. Computer Science", programCode: "",
    rows: [
      { code: "CS 101", title: "Introduction to Programming", credits: 3, group: "Year 1 · Fall", elective: false },
      { code: "MATH 1310", title: "College Algebra", credits: 3, group: "Year 1 · Fall", elective: false },
      { code: "CS 102", title: "Programming II", credits: 3, group: "Year 1 · Spring", elective: false },
      { code: "CS 450", title: "Machine Learning", credits: 3, group: "Electives", elective: true },
    ],
    sourceText: "CS 101 Introduction to Programming 3\n...",
  };

  it("makes a valid degree pack: term numbers from term headings, every heading as the area, electives kept", () => {
    const built = buildImportedDegree(defaultData(), draft, TODAY);
    const pack = built.pack!;
    expect(validatePack(pack)).toEqual([]);
    expect(pack).toMatchObject({ kind: "degree", school: "Riverside State University", programCode: "Custom", catalogVersion: "Imported", totalCUs: 12, officialUrl: "", retrieved: TODAY });
    expect(pack.courses).toEqual([
      { code: "CS 101", title: "Introduction to Programming", cus: 3, term: 1, area: "Year 1 · Fall" },
      { code: "MATH 1310", title: "College Algebra", cus: 3, term: 1, area: "Year 1 · Fall" },
      { code: "CS 102", title: "Programming II", cus: 3, term: 2, area: "Year 1 · Spring" },
      { code: "CS 450", title: "Machine Learning", cus: 3, area: "Electives", elective: true },
    ]);
    expect(pack.sourceNote).toBe(draft.sourceText);
  });

  it("names every problem with the rows", () => {
    const bad = buildImportedDegree(defaultData(), {
      ...draft, school: "", rows: [
        { code: "", title: "x", credits: 3, group: "", elective: false },
        { code: "CS 1", title: "", credits: 3, group: "", elective: false },
        { code: "CS 2", title: "Two", credits: null, group: "", elective: false },
        { code: "CS 3", title: "Three", credits: 3, group: "", elective: false },
        { code: "cs 3", title: "Three again", credits: 3, group: "", elective: false },
      ],
    }, TODAY);
    expect(bad.errors).toEqual([
      "Name the school.",
      "Row 1: the course code is missing",
      "Row 2: the course title is missing",
      "Row 3: the credits must be a number above 0 and at most 30",
      "Row 5: course cs 3 is listed twice",
    ]);
    expect(buildImportedDegree(defaultData(), { ...draft, rows: [] }, TODAY).errors).toEqual(["Add at least one course."]);
  });

  it("cuts a long source text to the pack's limit", () => {
    const pack = buildImportedDegree(defaultData(), { ...draft, sourceText: "y".repeat(MAX_SOURCE_NOTE + 10) }, TODAY).pack!;
    expect(pack.sourceNote!.length).toBeLessThanOrEqual(MAX_SOURCE_NOTE);
    expect(validatePack(pack)).toEqual([]);
  });

  it("saves, survives a reload, starts as a track, exports and imports again", () => {
    const pack = buildImportedDegree(defaultData(), draft, TODAY).pack!;
    let d = reducer(defaultData(), { t: "addDegreePack", pack });
    d = reducer(d, { t: "startDegree", packId: pack.id });
    expect(d.profile.degreeId).toBe(d.degrees[0].id);
    const reloaded = migrate(JSON.parse(JSON.stringify(d)));
    expect(reloaded.customDegrees).toEqual([pack]);
    // Export is the pack's JSON; importing it again needs a free id.
    const file = JSON.stringify(pack);
    expect(readAnyPackFile(file, [], reloaded.customDegrees).errors).toEqual([`a custom degree with the id "${pack.id}" is already imported; use a different id`]);
    expect(readAnyPackFile(file, [], []).degree).toEqual(pack);
    expect(readAnyPackFile(JSON.stringify({ ...pack, id: "wgu-bscs" }), [], []).errors?.[0]).toMatch(/built-in program/);
    expect(readAnyPackFile(JSON.stringify({ ...pack, courses: [{ ...pack.courses[0], elective: "yes" }] }), [], []).errors).toContain(
      "course CS 101: elective must be true or false",
    );
  });

  it("compares against another program by code, then by title", () => {
    const from = buildImportedDegree(defaultData(), draft, TODAY).pack!;
    const to: DegreePack = {
      ...from, id: "other", name: "B.S. Data Science",
      courses: [{ code: "CS 101", title: "Intro", cus: 3 }, { code: "MTH 131", title: "College Algebra", cus: 3 }, { code: "DS 200", title: "Statistics", cus: 3 }],
      totalCUs: 9,
    };
    const track = { id: "t", packId: from.id, courses: { "CS 101": { status: "passed" as const, on: TODAY }, "MATH 1310": { status: "transferred" as const } }, terms: [] };
    const c = carryOver(from, track, to);
    expect(c.carried.map((x) => [x.from.code, x.to.code])).toEqual([["CS 101", "CS 101"], ["MATH 1310", "MTH 131"]]);
  });
});
