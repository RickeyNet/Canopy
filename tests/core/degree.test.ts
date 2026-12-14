import { describe, expect, it } from "vitest";
import { defaultData, migrate, reducer } from "../../src/core/data";
import {
  MIN_TERM_CUS, activeDegree, carryOver, certOffers, currentTerm, degreePace, degreeProgress, matchCourse, nextCourse,
  nextTermStart, termEnd, termProgress,
} from "../../src/core/degree";
import { addMonths } from "../../src/core/dates";
import { buildCustomDegree, parseDegreeCourses } from "../../src/core/customDegree";
import { listPacks, validatePack } from "../../src/core/packs";
import { DEGREE_PACKS, degreeLevel, findDegree, groupDegrees, listDegrees } from "../../src/core/packs/degrees";
import { isCertPack, isCoursePack, isDegreePack, type AppData, type DegreePack, type DegreeTrack } from "../../src/core/types";

const cyber = findDegree("wgu-bscsia")!;
const cs = findDegree("wgu-bscs")!;
const swe = findDegree("wgu-bsswe")!;
const passed = (on = "2026-11-20") => ({ status: "passed" as const, on });
/** The user's first Cybersecurity term: the four term-1 courses of the standard path. */
const TERM1 = ["C458", "D685", "D270", "E004"];
const firstTerm = (): DegreeTrack => ({
  id: "wgu-bscsia", packId: "wgu-bscsia", terms: [{ id: "t1", start: "2026-06-01", courses: TERM1 }],
  courses: Object.fromEntries(TERM1.map((c) => [c, passed()])),
});
const withDegree = (track: DegreeTrack, over: Partial<AppData> = {}): AppData =>
  ({ ...defaultData(), degrees: [track], profile: { earned: [], activeTrackIds: [], degreeId: track.id }, ...over });

describe("WGU degree packs (from WGU's catalog and program guides)", () => {
  /**
   * Every WGU School of Technology program in the December 2026 catalog, one pack per specialization or track:
   * [id, program code, name, courses, total CUs (the catalog table's, which the build checked against the guide's
   * standard path: its "Total CUs" line, or the sum of its rows where the guide prints none), catalog version].
   */
  const PROGRAMS: [string, string, string, number, number, string][] = [
    ["wgu-bsaie", "BSAIE", "Bachelor of Science, AI Engineering", 40, 121, "202607"],
    ["wgu-bsaiio", "BSAIIO", "Bachelor of Science, AI Infrastructure and Operations", 40, 125, "202701"],
    ["wgu-bsaisec", "BSAISEC", "Bachelor of Science, AI Security", 41, 130, "202701"],
    ["wgu-bscne", "BSCNE", "Bachelor of Science, Cloud and Network Engineering", 34, 109, "202510"],
    ["wgu-bscneaws", "BSCNEAWS", "Bachelor of Science, Cloud and Network Engineering - Amazon Web Services", 35, 112, "202510"],
    ["wgu-bscnecis", "BSCNECIS", "Bachelor of Science, Cloud and Network Engineering - Cisco", 32, 112, "202510"],
    ["wgu-bscneazr", "BSCNEAZR", "Bachelor of Science, Cloud and Network Engineering - Microsoft Azure", 35, 112, "202510"],
    ["wgu-bscs", "BSCS", "Bachelor of Science, Computer Science", 39, 121, "202611"],
    ["wgu-mscsug", "MSCSUG", "Bachelor of Science, Computer Science (BSCS to MSCS)", 39, 120, "202611"],
    ["wgu-bscsia", "BSCSIA", "Bachelor of Science, Cybersecurity and Information Assurance", 37, 122, "202610"],
    ["wgu-bsda", "BSDA", "Bachelor of Science, Data Analytics", 42, 122, "202309"],
    ["wgu-bsit", "BSIT", "Bachelor of Science, Information Technology", 35, 110, "202604"],
    ["wgu-msitug", "MSITUG", "Bachelor of Science, Information Technology (BSIT to MSIT)", 35, 110, "202604"],
    ["wgu-bsswe", "BSSWE", "Bachelor of Science, Software Engineering", 39, 120, "202610"],
    ["wgu-mssweug", "MSSWEUG", "Bachelor of Science, Software Engineering (BSSWE to MSSWE)", 39, 120, "202610"],
    ["wgu-mscsaiml", "MSCSAIML", "Master of Science, Computer Science, Artificial Intelligence and Machine Learning", 10, 31, "202504"],
    ["wgu-mscscs", "MSCSCS", "Master of Science, Computer Science, Computing Systems", 10, 31, "202504"],
    ["wgu-mscshci", "MSCSHCI", "Master of Science, Computer Science, Human-Computer Interaction", 10, 31, "202504"],
    ["wgu-mscsia", "MSCSIA", "Master of Science, Cybersecurity and Information Assurance", 11, 36, "202610"],
    ["wgu-msdads", "MSDADS", "Master of Science, Data Analytics - Data Science", 11, 32, "202408"],
    ["wgu-msdade", "MSDADE", "Master of Science, Data Analytics - Data Engineering", 11, 32, "202408"],
    ["wgu-msdadpe", "MSDADPE", "Master of Science, Data Analytics - Decision Process Engineering", 11, 33, "202408"],
    ["wgu-msit", "MSIT", "Master of Science, Information Technology", 11, 32, "202604"],
    ["wgu-msitpm", "MSITPM", "Master of Science, Information Technology - Product Management", 10, 30, "202604"],
    ["wgu-mssweaie", "MSSWEAIE", "Master of Science, Software Engineering - AI Engineering", 10, 30, "202504"],
    ["wgu-msswedoe", "MSSWEDOE", "Master of Science, Software Engineering - DevOps Engineering", 10, 30, "202504"],
    ["wgu-mssweddd", "MSSWEDDD", "Master of Science, Software Engineering - Domain Driven Design", 10, 30, "202504"],
  ];
  /** Its guide PDF has no text layer, so it has no areas of study (codes, CUs and terms come from the catalog). */
  const NO_AREAS = new Set(["wgu-mscsug"]);

  it("ships 27 degree packs: every School of Technology program, 15 bachelor's and 12 master's", () => {
    expect(DEGREE_PACKS).toHaveLength(27);
    expect(DEGREE_PACKS.map((p) => p.id)).toEqual(PROGRAMS.map((p) => p[0]));
    expect(DEGREE_PACKS.filter((p) => degreeLevel(p) === "Bachelor's")).toHaveLength(15);
    expect(DEGREE_PACKS.filter((p) => degreeLevel(p) === "Master's")).toHaveLength(12);
    expect(new Set(DEGREE_PACKS.map((p) => p.id)).size).toBe(27);
  });
  it.each(PROGRAMS)("%s is valid: code, courses, CUs, catalog version", (id, code, name, courses, cus, version) => {
    const p = findDegree(id)!;
    expect(validatePack(p)).toEqual([]);
    expect([p.programCode, p.name, p.courses.length, p.totalCUs, p.catalogVersion]).toEqual([code, name, courses, cus, version]);
    expect(p.courses.reduce((s, c) => s + c.cus, 0)).toBe(cus);
    expect(p.school).toBe("Western Governors University");
    expect(p.officialUrl).toBe(`https://www.wgu.edu/content/dam/wgu-65-assets/western-governors/documents/program-guides/information-technology/${code}.pdf`);
    expect(p.programUrl).toMatch(/^https:\/\/www\.wgu\.edu\/online-it-degrees\/.+\.html$/);
    // Every course has the guide's term and area of study.
    for (const c of p.courses) expect(NO_AREAS.has(id) ? c.term : c.term && c.area, c.code).toBeTruthy();
  });
  it("keeps course codes identical across programs, so shared courses carry over between bachelor's packs", () => {
    const it_ = findDegree("wgu-bsit")!;
    const cne = findDegree("wgu-bscne")!;
    const da = findDegree("wgu-bsda")!;
    // General education and core IT courses the B.S. IT and B.S. Cloud and Network Engineering share.
    const done = ["C458", "D270", "C955", "E004", "D315", "D325", "D426", "D281"];
    const track: DegreeTrack = { id: "wgu-bsit", packId: "wgu-bsit", terms: [], courses: Object.fromEntries(done.map((c) => [c, passed()])) };
    const r = carryOver(it_, track, cne);
    expect(r.carried.map((c) => c.to.code).sort()).toEqual([...done].sort());
    expect(r.carried.every((c) => c.by === "code")).toBe(true);
    expect(r.dropped).toEqual([]);
    // To Data Analytics: the general education and data courses carry, the IT ones it doesn't have don't.
    const toDa = carryOver(it_, track, da);
    expect(toDa.carried.map((c) => c.to.code).sort()).toEqual(["C458", "C955", "D315", "D426"]);
    expect(toDa.dropped.map((c) => c.code).sort()).toEqual(["D270", "D281", "D325", "E004"]);
    // A track's courses (AWS) keep the general program's codes too.
    expect(carryOver(cne, { ...track, packId: "wgu-bscne" }, findDegree("wgu-bscneaws")!).carried.length).toBeGreaterThanOrEqual(6);
  });
  it("names the certs the M.S. Cybersecurity and B.S. AI Security guides align courses with", () => {
    const msc = findDegree("wgu-mscsia")!;
    expect(msc.courses.filter((c) => c.cert).map((c) => c.cert!.name)).toEqual(["CompTIA CySA+", "CompTIA Pentest+", "CompTIA SecurityX", "ISACA CISM", "ISACA AAISM"]);
    expect(msc.courses.find((c) => c.code === "D488")!.cert).toEqual({ name: "CompTIA SecurityX", packIds: ["securityx-cas-005"] });
    const ais = findDegree("wgu-bsaisec")!;
    expect(ais.courses.find((c) => c.code === "E172")!.cert).toEqual({ name: "AWS Certified AI Practitioner", packIds: ["aws-aif-c01"] });
    expect(ais.courses.find((c) => c.code === "D329")!.cert).toEqual({ name: "CompTIA Security+", packIds: ["secplus-sy0-801"] });
    expect(ais.courses.filter((c) => c.cert)).toHaveLength(6);
  });
  it("reads a program's level from its name, and groups and searches programs by school and level", () => {
    expect(["Bachelor of Science, X", "B.S. Nursing", "BS Biology", "BA History", "BSN"].map((name) => degreeLevel({ name })))
      .toEqual(Array(5).fill("Bachelor's"));
    expect(["Master of Science, X", "M.S. Data", "MS IT", "MBA", "M.Ed. Learning", "MA Teaching"].map((name) => degreeLevel({ name })))
      .toEqual(Array(6).fill("Master's"));
    expect(["Mathematics", "Basic Welding", "Associate of Science", "Certificate"].map((name) => degreeLevel({ name }))).toEqual(Array(4).fill("Other"));
    const custom: DegreePack = { ...cyber, id: "custom-1", school: "State University", name: "Associate of Applied Science, Networking", programCode: "AAS" };
    const groups = groupDegrees([...DEGREE_PACKS, custom]);
    expect(groups.map((g) => [g.school, g.level, g.programs.length])).toEqual([
      ["Western Governors University", "Bachelor's", 15],
      ["Western Governors University", "Master's", 12],
      ["State University", "Other", 1],
    ]);
    expect(groupDegrees(DEGREE_PACKS, "cloud").flatMap((g) => g.programs.map((p) => p.programCode)))
      .toEqual(["BSCNE", "BSCNEAWS", "BSCNECIS", "BSCNEAZR"]);
    expect(groupDegrees(DEGREE_PACKS, "master data").flatMap((g) => g.programs.map((p) => p.programCode))).toEqual(["MSDADS", "MSDADE", "MSDADPE"]);
    // The accelerated program names its parts: "(BSIT to MSIT)".
    expect(groupDegrees(DEGREE_PACKS, "bsit")[0].programs.map((p) => p.id)).toEqual(["wgu-bsit", "wgu-msitug"]);
    expect(groupDegrees(DEGREE_PACKS, "wgu").length).toBe(2);
    expect(groupDegrees(DEGREE_PACKS, "no such program")).toEqual([]);
  });
  it("matches the catalog's first and last rows", () => {
    expect(cyber.courses[0]).toMatchObject({ code: "C458", title: "Health, Fitness, and Wellness", cus: 4, term: 1, area: "General Education" });
    expect(cyber.courses.at(-1)).toMatchObject({ code: "D833", title: "Cybersecurity and Information Assurance Capstone", cus: 4, term: 10 });
    expect(cs.courses.at(-1)).toMatchObject({ code: "D687", title: "Computer Science Project Development with a Team" });
    expect(swe.courses[0]).toMatchObject({ code: "E063", title: "Introduction to Software Engineering", area: "Software" });
  });
  it("names the certs the Cybersecurity guide aligns courses with, linked to bundled cert packs", () => {
    const cert = (code: string) => cyber.courses.find((c) => c.code === code)!.cert;
    expect(cyber.courses.filter((c) => c.cert)).toHaveLength(12);
    expect(cert("D325")).toEqual({ name: "CompTIA Network+", packIds: ["netplus-n10-009"] });
    expect(cert("D316")).toEqual({ name: "CompTIA A+", packIds: ["aplus-220-1201", "aplus-220-1202"] });
    expect(cert("C845")).toEqual({ name: "Systems Security Certified Practitioner (SSCP)" });
  });
  it("is a third pack kind: never a cert or a course", () => {
    for (const p of DEGREE_PACKS) {
      expect(isDegreePack(p)).toBe(true);
      expect(validatePack({ ...p, courses: [] }).join()).toMatch(/at least one course/);
    }
    expect(validatePack({ ...cyber, totalCUs: 120 }).join()).toMatch(/add up to 122/);
    expect(validatePack({ ...cyber, courses: [...cyber.courses, cyber.courses[0]], totalCUs: 126 }).join()).toMatch(/C458 is listed twice/);
    expect(validatePack({ ...cyber, officialUrl: "http://x" }).join()).toMatch(/officialUrl/);
    // Degrees live apart from cert and course packs: those lists and readers never see one.
    expect(isDegreePack({ kind: "course" })).toBe(false);
    expect(listPacks().some((p) => isDegreePack(p) || p.id.startsWith("wgu-"))).toBe(false);
    expect(listPacks().every((p) => isCertPack(p) !== isCoursePack(p))).toBe(true);
  });
});

describe("progress, terms and pace", () => {
  it("counts CUs done (passed and transferred), remaining and percent", () => {
    const t = firstTerm();
    t.courses.D333 = { status: "transferred" };
    t.courses.D316 = { status: "in-progress" };
    expect(degreeProgress(cyber, t)).toEqual({
      totalCUs: 122, doneCUs: 4 + 2 + 3 + 3 + 3, remainingCUs: 107, percent: 12, passed: 4, transferred: 1, inProgress: 1, courses: 37,
    });
  });
  it("a WGU term is six months; the current term and its progress", () => {
    const t = firstTerm();
    expect(termEnd(t.terms[0])).toBe("2026-11-30");
    expect(addMonths("2026-08-31", 6)).toBe("2027-02-28");
    expect(currentTerm(t, "2026-11-30")?.id).toBe("t1");
    expect(currentTerm(t, "2026-12-01")).toBeUndefined();
    expect(nextTermStart(t, "2026-12-13")).toBe("2026-12-01");
    const p = termProgress(cyber, t, t.terms[0], "2026-11-01");
    expect([p.number, p.enrolledCUs, p.doneCUs, p.percent, p.daysLeft]).toEqual([1, 12, 12, 100, 30]);
  });
  it("next course: in progress in the current term, else the term's first not started, else the guide's first", () => {
    const t: DegreeTrack = { ...firstTerm(), courses: { C458: passed() } };
    expect(nextCourse(cyber, t, "2026-07-01")?.code).toBe("D685");
    t.courses.E004 = { status: "in-progress" };
    expect(nextCourse(cyber, t, "2026-07-01")?.code).toBe("E004");
    // After the term: the in-progress course still comes first, then the standard path.
    expect(nextCourse(cyber, t, "2027-01-01")?.code).toBe("E004");
    expect(nextCourse(cyber, firstTerm(), "2027-01-01")?.code).toBe("D333");
  });
  it("on-time pace: CUs per term to finish by the target date", () => {
    const t: DegreeTrack = { ...firstTerm(), terms: [...firstTerm().terms, { id: "t2", start: "2026-12-01", courses: ["D333", "D316", "C955", "C683"] }] };
    expect(degreePace(cyber, t, "2026-12-13").status).toBe("no-target");
    // 110 CUs left; terms starting 2026-12-01 .. 2028-06-01 before 2028-11-30: 4 terms -> 28 a term; enrolled 12.
    const pace = degreePace(cyber, { ...t, targetDate: "2028-11-30" }, "2026-12-13");
    expect(pace).toEqual({ status: "behind", remainingCUs: 110, termsLeft: 4, perTerm: 28, currentCUs: 12 });
    expect(degreePace(cyber, { ...t, targetDate: "2031-11-30" }, "2026-12-13")).toMatchObject({ status: "on-track", termsLeft: 10, perTerm: 11 });
    expect(degreePace(cyber, { ...t, terms: [], targetDate: "2028-11-30" }, "2026-12-13")).toMatchObject({ status: "no-term", termsLeft: 4 });
    expect(degreePace(cyber, { ...t, targetDate: "2026-01-01" }, "2026-12-13").status).toBe("target-passed");
    expect(MIN_TERM_CUS).toBe(12);
  });
});

describe("program change comparison", () => {
  it("Cybersecurity's first term carries to Computer Science and Software Engineering by code, then title", () => {
    const toCs = carryOver(cyber, firstTerm(), cs);
    expect(toCs.carried.map((c) => c.to.code)).toEqual(["C458", "D685", "D270"]);
    expect(toCs.dropped.map((c) => c.code)).toEqual(["E004"]);
    expect([toCs.carriedCUs, toCs.remainingCUs, toCs.percent]).toEqual([9, 112, 7]);
    const toSwe = carryOver(cyber, firstTerm(), swe);
    expect(toSwe.carried.map((c) => c.to.code)).toEqual(["C458", "D270"]);
    expect(toSwe.dropped.map((c) => c.code)).toEqual(["D685", "E004"]);
    expect(toSwe.remaining).toHaveLength(37);
  });
  it("matches an exact title when the codes differ, and never matches one course twice", () => {
    const calc = cs.courses.find((c) => c.code === "C958")!;
    expect(matchCourse(calc, swe)?.code).toBe("E067");
    const track: DegreeTrack = { id: "x", packId: cs.id, terms: [], courses: { C958: passed() } };
    expect(carryOver(cs, track, swe).carried).toMatchObject([{ to: { code: "E067" }, by: "title" }]);
    // Courses in progress don't carry.
    expect(carryOver(cs, { ...track, courses: { C958: { status: "in-progress" } } }, swe).carried).toEqual([]);
  });
});

describe("degree actions", () => {
  const start = () => reducer(withDegree(firstTerm(), { degrees: [], profile: { earned: [], activeTrackIds: [] } }), { t: "startDegree", packId: "wgu-bscsia" });
  it("startDegree makes the track once, with nothing pre-filled, and pursues it", () => {
    const d = start();
    expect(d.degrees).toEqual([{ id: "wgu-bscsia", packId: "wgu-bscsia", courses: {}, terms: [] }]);
    expect(activeDegree(d)?.pack.id).toBe("wgu-bscsia");
    const again = reducer(d, { t: "startDegree", packId: "wgu-bscsia", courses: { D325: passed(), NOPE: passed() } });
    expect(again.degrees).toHaveLength(1);
    expect(again.degrees[0].courses).toEqual({ D325: passed() });
    expect(reducer(d, { t: "startDegree", packId: "nope" })).toBe(d);
  });
  it("setDegreeCourse sets or clears a state; passing a course never marks its cert earned", () => {
    let d = start();
    d = reducer(d, { t: "setDegreeCourse", trackId: "wgu-bscsia", code: "D325", state: passed("2026-12-01") });
    expect(d.degrees[0].courses.D325).toEqual(passed("2026-12-01"));
    expect(d.profile.earned).toEqual([]);
    expect(certOffers(d, cyber.courses.find((c) => c.code === "D325")!)).toEqual(["netplus-n10-009"]);
    // Once earned (the user accepted the offer), it isn't offered again.
    const earned = reducer(d, { t: "setEarned", packId: "netplus-n10-009", earned: true, on: "2026-12-01" });
    expect(certOffers(earned, cyber.courses.find((c) => c.code === "D325")!)).toEqual([]);
    // No bundled pack for SSCP: nothing to offer.
    expect(certOffers(d, cyber.courses.find((c) => c.code === "C845")!)).toEqual([]);
    d = reducer(d, { t: "setDegreeCourse", trackId: "wgu-bscsia", code: "D325", state: null });
    expect(d.degrees[0].courses).toEqual({});
    // An in-progress course keeps no day; an unknown course is ignored.
    d = reducer(d, { t: "setDegreeCourse", trackId: "wgu-bscsia", code: "D316", state: { status: "in-progress", on: "2026-12-01" } });
    expect(d.degrees[0].courses.D316).toEqual({ status: "in-progress" });
    expect(reducer(d, { t: "setDegreeCourse", trackId: "wgu-bscsia", code: "ZZZ", state: passed() }).degrees).toEqual(d.degrees);
  });
  it("terms and the target date", () => {
    let d = start();
    d = reducer(d, { t: "upsertDegreeTerm", trackId: "wgu-bscsia", term: { id: "t1", start: "2026-06-01", courses: ["C458", "C458", "NOPE"] } });
    expect(d.degrees[0].terms).toEqual([{ id: "t1", start: "2026-06-01", courses: ["C458"] }]);
    d = reducer(d, { t: "upsertDegreeTerm", trackId: "wgu-bscsia", term: { id: "t1", start: "2026-06-01", courses: TERM1 } });
    expect(d.degrees[0].terms[0].courses).toEqual(TERM1);
    expect(reducer(d, { t: "upsertDegreeTerm", trackId: "wgu-bscsia", term: { id: "t2", start: "June", courses: [] } })).toBe(d);
    d = reducer(d, { t: "setDegreeTarget", trackId: "wgu-bscsia", targetDate: "2029-05-31" });
    expect(d.degrees[0].targetDate).toBe("2029-05-31");
    d = reducer(d, { t: "setDegreeTarget", trackId: "wgu-bscsia" });
    expect(d.degrees[0].targetDate).toBeUndefined();
    d = reducer(d, { t: "deleteDegreeTerm", trackId: "wgu-bscsia", termId: "t1" });
    expect(d.degrees[0].terms).toEqual([]);
  });
  it("switchDegree keeps the old track and carries passed courses (and the terms' courses the new program has) to it", () => {
    const t2 = { id: "t2", start: "2026-12-01", courses: ["D333", "D316", "C955"] };
    const d0 = withDegree({ ...firstTerm(), terms: [...firstTerm().terms, t2], courses: { ...firstTerm().courses, D316: { status: "in-progress" } }, targetDate: "2029-05-31" });
    const d = reducer(d0, { t: "switchDegree", fromTrackId: "wgu-bscsia", packId: "wgu-bscs" });
    expect(d.degrees[0]).toEqual(d0.degrees[0]);
    expect(d.degrees[1]).toEqual({
      id: "wgu-bscs", packId: "wgu-bscs", switchedFrom: "wgu-bscsia", targetDate: "2029-05-31",
      courses: { C458: passed(), D685: passed(), D270: passed() },
      // Term 2's enrollments the new program has stay (IT Foundations isn't in it); in-progress states don't carry.
      terms: [{ id: "t1", start: "2026-06-01", courses: ["C458", "D685", "D270"] }, { ...t2, courses: ["D333", "C955"] }],
    });
    expect(d.profile.degreeId).toBe("wgu-bscs");
    // Switching on to Software Engineering: Calculus I is matched by title and remembers its first code.
    const withCalc = reducer(d, { t: "setDegreeCourse", trackId: "wgu-bscs", code: "C958", state: passed("2027-01-10") });
    const toSwe = reducer(withCalc, { t: "switchDegree", fromTrackId: "wgu-bscs", packId: "wgu-bsswe" });
    expect(toSwe.degrees[2].courses.E067).toEqual({ ...passed("2027-01-10"), via: "C958" });
    expect(toSwe.degrees).toHaveLength(3);
    // Back to Cybersecurity: its kept track keeps its own states and gains nothing it already has.
    const back = reducer(toSwe, { t: "switchDegree", fromTrackId: "wgu-bsswe", packId: "wgu-bscsia" });
    expect(back.degrees).toHaveLength(3);
    expect(back.degrees[0].courses).toEqual(d0.degrees[0].courses);
    expect(back.profile.degreeId).toBe("wgu-bscsia");
  });
  it("setActiveDegree pursues a kept track or none, deleting nothing", () => {
    const d = reducer(withDegree(firstTerm()), { t: "setActiveDegree" });
    expect(d.profile.degreeId).toBeUndefined();
    expect(d.degrees).toHaveLength(1);
    expect(reducer(d, { t: "setActiveDegree", trackId: "wgu-bscsia" }).profile.degreeId).toBe("wgu-bscsia");
    expect(reducer(d, { t: "setActiveDegree", trackId: "nope" })).toBe(d);
  });
});

describe("custom degrees", () => {
  it("reads code, title, credits per line, by tabs or commas; a title may hold commas", () => {
    const { courses, errors } = parseDegreeCourses("CS 101, Intro to Programming, 3\n\nHLTH1\tHealth, Fitness, and Wellness\t4\nMATH 2, Calculus, x\nbad line");
    expect(courses).toEqual([
      { code: "CS 101", title: "Intro to Programming", cus: 3 },
      { code: "HLTH1", title: "Health, Fitness, and Wellness", cus: 4 },
    ]);
    expect(errors).toEqual([
      "Line 4: the credits must be a number from 0.5 to 30",
      "Line 5: write the code, the title and the credits, separated by commas or tabs",
    ]);
  });
  it("builds a valid degree pack that works like a bundled one", () => {
    const draft = { school: "State University", name: "B.S. Computer Science", programCode: "", courses: "CS 101, Intro, 3\nCS 102, Data Structures, 4\nENG 1, Composition, 3" };
    const built = buildCustomDegree(defaultData(), draft, "2026-12-13");
    expect(built.errors).toBeUndefined();
    const pack = built.pack!;
    expect(pack).toMatchObject({ kind: "degree", id: "custom-degree-state-university-b-s-computer-science", totalCUs: 10, programCode: "Custom", officialUrl: "" });
    expect(validatePack(pack)).toEqual([]);
    let d = reducer(defaultData(), { t: "addDegreePack", pack });
    expect(listDegrees(d.customDegrees).at(-1)?.id).toBe(pack.id);
    // A second add with the same id is ignored.
    expect(reducer(d, { t: "addDegreePack", pack }).customDegrees).toHaveLength(1);
    d = reducer(d, { t: "startDegree", packId: pack.id, courses: { "CS 101": passed() } });
    expect(degreeProgress(pack, d.degrees[0])).toMatchObject({ doneCUs: 3, remainingCUs: 7, percent: 30 });
    expect(buildCustomDegree(d, { ...draft, school: " " }, "2026-12-13").errors).toEqual(["Name the school."]);
    expect(buildCustomDegree(d, { ...draft, courses: "" }, "2026-12-13").errors).toEqual(["Paste at least one course: code, title, credits."]);
    // The next one with the same name gets a free id.
    expect(buildCustomDegree(d, draft, "2026-12-13").pack?.id).toBe(`${pack.id}-2`);
  });
});

describe("migrate: degree fields", () => {
  const raw = (over: Record<string, unknown>) => ({ ...JSON.parse(JSON.stringify(defaultData())), ...over });
  it("an older file without degree fields loads with none", () => {
    const { degrees: _d, customDegrees: _c, ...old } = raw({});
    const d = migrate(old);
    expect(d.degrees).toEqual([]);
    expect(d.customDegrees).toEqual([]);
    expect(d.profile.degreeId).toBeUndefined();
  });
  it("keeps valid tracks, repairs bad course states, days and terms, and drops unknown programs", () => {
    const custom: DegreePack = buildCustomDegree(defaultData(), { school: "S", name: "N", programCode: "", courses: "A1, Alpha, 3" }, "2026-12-13").pack!;
    const d = migrate(raw({
      customDegrees: [custom, { ...custom, id: "wgu-bscs" }, { kind: "degree", id: "broken" }],
      degrees: [
        {
          id: "wgu-bscsia", packId: "wgu-bscsia", targetDate: "someday", switchedFrom: 5,
          courses: { C458: { status: "passed", on: "2026-11-20" }, D685: { status: "passed", on: "bad" }, D270: { status: "done" }, NOPE: { status: "passed" } },
          terms: [{ id: "t1", start: "2026-06-01", courses: ["C458", "NOPE"] }, { id: "t2", start: "bad", courses: [] }, { id: "t1", start: "2027-01-01", courses: [] }],
        },
        { id: "wgu-bscsia", packId: "wgu-bscs", courses: {}, terms: [] },
        { id: "gone", packId: "no-such-program", courses: {}, terms: [] },
        { id: custom.id, packId: custom.id, courses: { A1: { status: "transferred" } } },
      ],
      profile: { earned: [], activeTrackIds: [], degreeId: "wgu-bscsia" },
    }));
    expect(d.customDegrees).toEqual([custom]);
    expect(d.degrees).toEqual([
      {
        id: "wgu-bscsia", packId: "wgu-bscsia",
        courses: { C458: { status: "passed", on: "2026-11-20" }, D685: { status: "passed" } },
        terms: [{ id: "t1", start: "2026-06-01", courses: ["C458"] }],
      },
      { id: custom.id, packId: custom.id, courses: { A1: { status: "transferred" } }, terms: [] },
    ]);
    expect(d.profile.degreeId).toBe("wgu-bscsia");
    expect(migrate(raw({ profile: { earned: [], activeTrackIds: [], degreeId: "gone" } })).profile.degreeId).toBeUndefined();
  });
});
