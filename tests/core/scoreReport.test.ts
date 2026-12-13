import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchReport, parseReportReply, parseReportText, type ScoreReport } from "../../src/core/scoreReport";
import { pack } from "./fixtures";

const file = readFileSync(new URL("../../docs/sources/boson-scor-category-breakdown.txt", import.meta.url), "utf8").replace(/\r/g, "");
/** The screen's text, without the transcriber's header. */
const sample = file.slice(file.indexOf("\n----\n") + 6);

const EXPECTED = [
  { number: 1, name: "Security Concepts", pct: 71, questions: 31 },
  { number: 2, name: "Network Security", pct: 76.2, questions: 21 },
  { number: 3, name: "Securing the Cloud", pct: 70, questions: 10 },
  { number: 4, name: "Content Security", pct: 68.2, questions: 22 },
  { number: 5, name: "Endpoint Protection and Detection", pct: 70, questions: 10 },
  { number: 6, name: "Secure Network Access, Visibility, and Enforcement", pct: 72.7, questions: 11 },
];

const oneLine = EXPECTED.map((c) => `${c.number}. ${c.name} ${c.pct}% ${c.questions} Questions`).join("\n");

const report = (r: ReturnType<typeof parseReportText>): ScoreReport => {
  if ("error" in r) throw new Error(r.error);
  return r;
};
const error = (r: ReturnType<typeof parseReportText>) => {
  if (!("error" in r)) throw new Error(`expected an error, got ${JSON.stringify(r)}`);
  return r.error;
};

describe("parseReportText", () => {
  it("reads the transcribed Category Breakdown, ignoring the tab names", () => {
    expect(report(parseReportText(sample))).toEqual({ categories: EXPECTED });
  });

  it("reads one line per category, Windows line ends and stray spacing", () => {
    expect(report(parseReportText(oneLine)).categories).toEqual(EXPECTED);
    expect(report(parseReportText(`\r\n  Category Breakdown\t\r\n${oneLine.replace(/\n/g, "\r\n")}  \r\n`)).categories).toEqual(EXPECTED);
    expect(report(parseReportText(EXPECTED.map((c) => `${c.number}. ${c.name}\t${c.pct} %\n${c.questions} Questions`).join("\n\n"))).categories).toEqual(EXPECTED);
  });

  it("reads everything copied as one long line", () => {
    expect(report(parseReportText(`Question Review Category Breakdown References ${oneLine.replace(/\n/g, " ")}`)).categories).toEqual(EXPECTED);
  });

  it("keeps digits and periods that belong to a name", () => {
    const r = report(parseReportText("1. Wi-Fi 6.0 and 802.1X 50% 4 Questions\n2. IPv4 80% 1 Question"));
    expect(r.categories.map((c) => c.name)).toEqual(["Wi-Fi 6.0 and 802.1X", "IPv4"]);
  });

  it("takes an overall score only when the report states one", () => {
    expect(report(parseReportText(`Overall Score: 72%\n${oneLine}`)).overall).toBe(72);
    expect(report(parseReportText(sample)).overall).toBeUndefined();
  });

  it.each([
    ["a lost percentage", sample.replace("76.2%\n", "")],
    ["a lost question count", sample.replace("10 Questions\n", "")],
    ["a lost heading", sample.replace("3. Securing the Cloud\n", "")],
    ["a lost category", sample.replace("3. Securing the Cloud\n70%\n10 Questions\n", "")],
    ["a percentage over 100", sample.replace("71%", "710%")],
    ["a zero question count", sample.replace("31 Questions", "0 Questions")],
    ["a garbled percentage", sample.replace("68.2%", "68.z%")],
    ["a lost percent sign", sample.replace("71%", "71")],
    ["a cut-off end", sample.slice(0, sample.indexOf("72.7%"))],
    ["the same category twice", `${sample}\n${sample}`],
  ])("rejects %s", (_what, text) => {
    expect(error(parseReportText(text))).toBeTruthy();
  });

  it("says so when there are no categories at all", () => {
    expect(error(parseReportText(""))).toMatch(/No score categories/);
    expect(error(parseReportText("hello\n71%"))).toMatch(/No score categories/);
  });
});

describe("parseReportReply", () => {
  const json = JSON.stringify({ categories: EXPECTED, overall: null });

  it("reads the asked-for JSON, bare or fenced in prose", () => {
    expect(report(parseReportReply(json))).toEqual({ categories: EXPECTED });
    expect(report(parseReportReply("Here it is:\n```json\n" + json + "\n```\nAnything {else}?"))).toEqual({ categories: EXPECTED });
  });

  it("accepts numbers written as strings and a stated overall score", () => {
    const r = report(parseReportReply(JSON.stringify({ overall: "72%", categories: [{ number: "1", name: " A ", pct: "71%", questions: "31" }] })));
    expect(r).toEqual({ categories: [{ number: 1, name: "A", pct: 71, questions: 31 }], overall: 72 });
  });

  const one = { number: 1, name: "A", pct: 50, questions: 5 };
  it.each([
    ["prose", "I can't read that image."],
    ["broken JSON", "{\"categories\": [{\"number\": 1,"],
    ["another shape", "{\"answer\": 42}"],
    ["no categories", "{\"categories\": []}"],
    ["a non-object category", "{\"categories\": [null]}"],
    ["a missing percentage", JSON.stringify({ categories: [{ ...one, pct: undefined }] })],
    ["a null percentage", JSON.stringify({ categories: [{ ...one, pct: null }] })],
    ["a percentage over 100", JSON.stringify({ categories: [{ ...one, pct: 140 }] })],
    ["a negative percentage", JSON.stringify({ categories: [{ ...one, pct: -1 }] })],
    ["no question count", JSON.stringify({ categories: [{ ...one, questions: 0 }] })],
    ["no name", JSON.stringify({ categories: [{ ...one, name: "" }] })],
    ["a repeated number", JSON.stringify({ categories: [one, one] })],
    ["a gap in the numbers", JSON.stringify({ categories: [one, { ...one, number: 3 }] })],
    ["an impossible overall", JSON.stringify({ categories: [one], overall: 900 })],
  ])("rejects %s", (_what, text) => {
    expect(error(parseReportReply(text))).toBeTruthy();
  });
});

describe("matchReport", () => {
  const parsed = report(parseReportText(sample));

  it("fills SCOR's six domains by number and works out the question-weighted overall", () => {
    const m = matchReport(parsed, pack);
    if ("error" in m) throw new Error(m.error);
    expect(m.domainScores).toEqual({ "1": 71, "2": 76.2, "3": 70, "4": 68.2, "5": 70, "6": 72.7 });
    expect(m.overallPct).toBe(71.4);
    expect(m.workedOut).toBe(true);
    // pack.scoreScale is 1000.
    expect(m.score).toBe(714);
    expect(m.rows.map((r) => r.number)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("flags only the names that differ", () => {
    const m = matchReport(parsed, pack);
    if ("error" in m) throw new Error(m.error);
    expect(m.rows.filter((r) => r.nameDiffers).map((r) => [r.name, r.domainName])).toEqual([
      ["Securing the Cloud", "Cloud Security"],
      ["Content Security", "Secure Service Edge"],
      ["Secure Network Access, Visibility, and Enforcement", "Network Access, Visibility, and Enforcement"],
    ]);
  });

  it("ignores case, punctuation and & when comparing names", () => {
    const categories = parsed.categories.map((c) => (c.number === 5 ? { ...c, name: "ENDPOINT protection & detection" } : c));
    const m = matchReport({ categories }, pack);
    expect("error" in m ? m.error : m.rows[4].nameDiffers).toBe(false);
  });

  it("uses the report's own overall score when it has one", () => {
    const m = matchReport({ ...parsed, overall: 80 }, pack);
    expect("error" in m ? m.error : [m.overallPct, m.score, m.workedOut]).toEqual([80, 800, false]);
  });

  it("rejects a report that lacks one of the cert's domains, such as a paste cut off between categories", () => {
    const m = matchReport({ categories: parsed.categories.slice(0, 5) }, pack);
    expect("error" in m && m.error).toMatch(/5 categories.*6 domains/);
  });

  it("keeps one decimal on a 100-point scale", () => {
    const m = matchReport(parsed, { ...pack, scoreScale: 100 });
    expect("error" in m ? m.error : m.score).toBe(71.4);
  });

  it("rejects a category the cert has no domain for", () => {
    const m = matchReport({ categories: [...parsed.categories, { number: 7, name: "Extra", pct: 1, questions: 1 }] }, pack);
    expect("error" in m && m.error).toMatch(/category 7/);
  });
});
