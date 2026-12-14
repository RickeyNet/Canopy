import { describe, expect, it } from "vitest";
import { buildCoachContext } from "../../src/core/aiContext";
import { migrate, reducer } from "../../src/core/data";
import {
  bandOf, certaintyOf, CLOSE_PCT, confidencePct, examPct, examSuggestion, latestCheck, MAX_OFFSET, readiness, READY_PCT, STALE_EXAM_DAYS,
} from "../../src/core/readiness";
import type { AppData, CertPack, CertTrack, LogEntry } from "../../src/core/types";
import { allConf, conf, entry, mkData, pack, track, TRACK } from "./fixtures";

const cert = pack as CertPack;
const TODAY = "2026-12-13";
const at = (day: string) => `${day}T12:00:00.000Z`;
const quiz = (day: string, id: string, score: number, questions?: number) =>
  entry(at(day), "quiz", 5, { subtopicIds: [id], score, ...(questions ? { questions } : {}) });
const exam = (day: string, score: number, domainScores?: Record<string, number>) =>
  entry(at(day), "practice-exam", 120, { score, ...(domainScores ? { domainScores } : {}) });
const allDomains = (pct: number) => Object.fromEntries(cert.domains.map((d) => [d.id, pct]));
const trackOf = (d: AppData): CertTrack => d.tracks.find((t) => t.id === TRACK)!;
const r = (d: AppData, today = TODAY) => readiness(d, cert, trackOf(d), today);
const topic = (d: AppData, id: string, today = TODAY) => r(d, today).topics.find((t) => t.subtopicId === id)!.mastery;

describe("readiness bands and certainty", () => {
  it("bands at 60 and 75", () => {
    expect([bandOf(CLOSE_PCT - 1), bandOf(CLOSE_PCT), bandOf(READY_PCT - 1), bandOf(READY_PCT)]).toEqual(["not-ready", "close", "close", "ready"]);
  });
  it("certainty from the share of evidence", () => {
    expect([certaintyOf(0.1), certaintyOf(0.5), certaintyOf(0.8)]).toEqual(["low", "medium", "high"]);
  });
  it("with no evidence is a guess: 25%, not ready, low certainty and a wide margin", () => {
    const x = r(mkData());
    expect([x.pct, x.band, x.certainty, x.sure]).toEqual([25, "not-ready", "low", 0]);
    expect(x.margin).toBe(30);
  });
});

describe("topic mastery", () => {
  it("a rating alone can't reach Likely ready, and is low certainty", () => {
    const x = r(mkData({ confidence: allConf(at("2026-12-01"), 5) }));
    expect(confidencePct(5)).toBe(90);
    expect(x.pct).toBeLessThan(READY_PCT);
    expect(x.pct).toBeGreaterThanOrEqual(READY_PCT - 2);
    expect(x.certainty).toBe("low");
  });
  it("trusts quiz accuracy more the more questions it is from", () => {
    const one = topic(mkData({ entries: [quiz(TODAY, "1.1", 100, 1)] }), "1.1");
    const twenty = topic(mkData({ entries: [quiz(TODAY, "1.1", 100, 20)] }), "1.1");
    expect(twenty).toBeGreaterThan(one);
    expect(twenty).toBeGreaterThan(90);
  });
  it("weights recent quizzes over old ones", () => {
    const better = topic(mkData({ entries: [quiz("2026-09-01", "1.1", 0, 10), quiz(TODAY, "1.1", 100, 10)] }), "1.1");
    const worse = topic(mkData({ entries: [quiz("2026-09-01", "1.1", 100, 10), quiz(TODAY, "1.1", 0, 10)] }), "1.1");
    expect(better).toBeGreaterThan(70);
    expect(worse).toBeLessThan(30);
  });
  it("reads a quiz's question count from the saved test when the entry has none", () => {
    const q = quiz(TODAY, "1.1", 100);
    const many = mkData({
      entries: [q],
      testHistory: [{ id: "s", trackId: TRACK, packId: cert.id, kind: "quiz", chosen: [], flagged: [], index: 0, startedAt: at(TODAY),
        entryIds: [q.id], questions: Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, subtopicId: "1.1", q: "?", choices: [], answer: 0, explanation: "", whyWrong: [] })) }],
    });
    expect(topic(many, "1.1")).toBeGreaterThan(topic(mkData({ entries: [quiz(TODAY, "1.1", 100)] }), "1.1"));
  });
  it("mixes in the latest practice exam's domain score, which fades with age", () => {
    const fresh = topic(mkData({ entries: [exam(TODAY, 900, { ...allDomains(50), 1: 95 })] }), "1.1");
    const old = topic(mkData({ entries: [exam("2026-08-01", 900, { ...allDomains(50), 1: 95 })] }), "1.1");
    expect(fresh).toBeGreaterThan(80);
    expect(old).toBeLessThan(fresh);
    // A newer exam replaces an older one's domain score.
    const replaced = topic(mkData({ entries: [exam("2026-12-01", 900, allDomains(95)), exam(TODAY, 500, allDomains(40))] }), "1.1");
    expect(replaced).toBeLessThan(50);
  });
});

describe("readiness", () => {
  it("weights topics by their domain's exam weight", () => {
    // Domain 2 is 25% of SCOR, domain 4 is 10%: mastering all of 2 is worth more.
    const of = (domainId: string) => mkData({
      entries: cert.subtopics.filter((s) => s.domainId === domainId).map((s) => quiz(TODAY, s.id, 100, 20)),
    });
    expect(r(of("2")).pct).toBeGreaterThan(r(of("4")).pct);
  });
  it("a full recent practice exam with quizzes gives high certainty and a narrow margin", () => {
    const d = mkData({
      confidence: allConf(at("2026-12-01"), 4),
      entries: [exam("2026-12-10", 820, allDomains(82)), ...cert.subtopics.map((s) => quiz(TODAY, s.id, 80, 10))],
    });
    const x = r(d);
    expect(x.certainty).toBe("high");
    expect(x.margin).toBeLessThan(15);
    expect(x.pct).toBeGreaterThan(70);
  });
  it("names the 3 topics costing the most points", () => {
    const d = mkData({ confidence: allConf(at("2026-12-01"), 4), entries: [quiz(TODAY, "2.1", 0, 20), quiz(TODAY, "2.2", 10, 20), quiz(TODAY, "1.1", 0, 20)] });
    const held = r(d).holdingBack.map((t) => t.subtopicId);
    expect(held).toHaveLength(3);
    expect(new Set(held)).toEqual(new Set(["2.1", "2.2", "1.1"]));
  });
  it("only counts another track's evidence on that track", () => {
    const other = { ...quiz(TODAY, "1.1", 100, 20), trackId: "other" };
    expect(topic(mkData({ entries: [other], confidence: [conf(at(TODAY), "1.1", 5, "other")] }), "1.1")).toBe(25);
  });
});

describe("examPct", () => {
  it("is the score on the pack's scale, else the domain scores by weight", () => {
    expect(examPct(exam(TODAY, 820), cert)).toBe(82);
    const noScore = entry(at(TODAY), "practice-exam", 60, { domainScores: allDomains(70) });
    expect(examPct(noScore, cert)).toBe(70);
    expect(examPct(entry(at(TODAY), "practice-exam", 60, { domainScores: { 1: 70 } }), cert)).toBeUndefined();
    expect(examPct(quiz(TODAY, "1.1", 90), cert)).toBeUndefined();
  });
});

describe("practice-exam check", () => {
  // Ratings of 4 alone say about 63%; the exam says 80%.
  const base = () => mkData({ confidence: allConf(at("2026-11-01"), 4) });
  it("logging a practice exam stores predicted, actual and the offset on the track", () => {
    const before = r(base()).pct;
    const e = exam("2026-12-12", 800, allDomains(80));
    const d = reducer(base(), { t: "addEntry", e });
    const check = trackOf(d).readinessCheck!;
    expect(check).toMatchObject({ entryId: e.id, predicted: before, actual: 80 });
    expect(check.offset).toBe(80 - before);
  });
  it("the offset corrects later ratings and quizzes", () => {
    let d = reducer(base(), { t: "addEntry", e: exam("2026-09-01", 800, allDomains(80)) });
    const corrected = r(d).pct;
    const uncorrected = readiness(d, cert, trackOf(d), TODAY, { offset: 0 }).pct;
    expect(corrected).toBeGreaterThan(uncorrected);
    // Kept within MAX_OFFSET.
    d = reducer(mkData({ confidence: allConf(at("2026-11-01"), 0) }), { t: "addEntry", e: exam("2026-12-12", 1000, allDomains(100)) });
    expect(trackOf(d).readinessCheck!.offset).toBe(MAX_OFFSET);
  });
  it("a later exam's prediction uses the earlier exam's correction", () => {
    const first = exam("2026-11-10", 800, allDomains(80));
    const second = exam("2026-12-12", 820, allDomains(82));
    const d = reducer(reducer(base(), { t: "addEntry", e: first }), { t: "addEntry", e: second });
    const withFirst = reducer(base(), { t: "addEntry", e: first });
    expect(trackOf(d).readinessCheck!.entryId).toBe(second.id);
    expect(trackOf(d).readinessCheck!.predicted).toBe(readiness(withFirst, cert, trackOf(withFirst), "2026-12-12").pct);
  });
  it("editing or deleting the exam rewrites or removes the check; other sessions leave it", () => {
    const e = exam("2026-12-12", 800, allDomains(80));
    let d = reducer(base(), { t: "addEntry", e });
    d = reducer(d, { t: "editEntry", e: { ...e, score: 700, domainScores: allDomains(70) } });
    expect(trackOf(d).readinessCheck!.actual).toBe(70);
    const q = quiz(TODAY, "1.1", 50, 5);
    expect(trackOf(reducer(d, { t: "addEntry", e: q })).readinessCheck).toEqual(trackOf(d).readinessCheck);
    d = reducer(d, { t: "deleteEntry", id: e.id });
    expect(trackOf(d).readinessCheck).toBeUndefined();
  });
  it("an exam with no result stores nothing", () => {
    const d = reducer(base(), { t: "addEntry", e: entry(at("2026-12-12"), "practice-exam", 60) });
    expect(trackOf(d).readinessCheck).toBeUndefined();
    expect(latestCheck(d, cert, trackOf(d))).toBeUndefined();
  });
  it("migrate keeps a good check and drops a malformed one", () => {
    const good = { entryId: "e", at: at(TODAY), predicted: 60, actual: 70, offset: 10 };
    const load = (readinessCheck: unknown) => migrate({ ...mkData(), tracks: [{ ...track, readinessCheck }] }).tracks[0].readinessCheck;
    expect(load(good)).toEqual(good);
    expect(load({ ...good, offset: 99 })).toBeUndefined();
    expect(load({ ...good, actual: "70" })).toBeUndefined();
    expect(load(undefined)).toBeUndefined();
  });
});

describe("practice-exam suggestion", () => {
  const studying = (day = "2026-12-12"): LogEntry => entry(at(day), "read", 30, { subtopicIds: ["1.1"] });
  const ready = () => ({ confidence: allConf(at("2026-11-01"), 4), entries: cert.subtopics.map((s) => quiz("2026-12-12", s.id, 85, 10)) });
  const sugg = (d: AppData) => examSuggestion(d, cert, trackOf(d), TODAY);

  it("suggests one when the estimate reaches about 75%, from the pack's Boson ExSim, with the import steps", () => {
    const d = mkData(ready());
    expect(r(d).pct).toBeGreaterThanOrEqual(READY_PCT - 2);
    const s = sugg(d)!;
    expect(s.reason).toBe("ready");
    expect(s.source).toEqual({ name: "Boson ExSim SCOR", url: "https://www.boson.com" });
    expect(s.boson).toBe(true);
    expect(s.steps.join(" ")).toMatch(/Category Breakdown/);
  });
  it("not below it, nor when the last exam already scored 75% or was days ago", () => {
    expect(sugg(mkData({ entries: [studying()] }))).toBeNull();
    const passed = mkData({ ...ready(), entries: [...ready().entries, exam("2026-12-05", 780, allDomains(78))] });
    expect(sugg(passed)).toBeNull();
    const justTook = mkData({ ...ready(), entries: [...ready().entries, exam("2026-12-12", 600, allDomains(60))] });
    expect(sugg(justTook)?.reason).not.toBe("ready");
  });
  it(`suggests one ${STALE_EXAM_DAYS}+ days after the last practice exam while studying`, () => {
    const old = exam("2026-11-29", 500, allDomains(50));
    expect(sugg(mkData({ entries: [old, studying()] }))).toMatchObject({ reason: "stale", daysSince: 14 });
    expect(sugg(mkData({ entries: [exam("2026-11-30", 500, allDomains(50)), studying()] }))).toBeNull();
    // Not studying: nothing logged in the last week.
    expect(sugg(mkData({ entries: [old, studying("2026-12-01")] }))).toBeNull();
    // Backfill isn't studying.
    expect(sugg(mkData({ entries: [old, { ...studying(), backfill: true }] }))).toBeNull();
  });
  it("gives general steps for a source that isn't Boson", () => {
    const other = { ...cert, suggestedSources: [{ name: "Some practice tests", kind: "practice-exam" as const, url: "https://example.com" }] };
    const d = mkData(ready());
    const s = examSuggestion(d, other, trackOf(d), TODAY)!;
    expect(s.boson).toBe(false);
    expect(s.steps.join(" ")).toMatch(/Import score report/);
  });
});

describe("coach context", () => {
  it("gives the coach the readiness number", () => {
    const d = mkData({ confidence: allConf(at("2026-11-01"), 3) });
    const ctx = buildCoachContext(d, cert, trackOf(d), TODAY);
    expect(ctx).toContain(`Exam readiness estimate: ${r(d).pct}%`);
    expect(ctx).toMatch(/Holding it back most: /);
  });
});
