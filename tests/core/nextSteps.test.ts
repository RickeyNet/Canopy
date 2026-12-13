import { describe, expect, it } from "vitest";
import { computePace, rankSubtopics } from "../../src/core/nextSteps";
import { currentConfidence, lastStudied } from "../../src/core/confidence";
import { TRACK, allConf, conf, entry, mkData, pack, track } from "./fixtures";

const T = "2026-12-11";

describe("confidence", () => {
  it("latest event wins; default 0", () => {
    const d = mkData({ confidence: [conf("2026-12-01T00:00", "1.1", 2), conf("2026-12-05T00:00", "1.1", 4)] });
    expect(currentConfidence(d, TRACK, "1.1")).toBe(4);
    expect(currentConfidence(d, TRACK, "1.2")).toBe(0);
  });
  it("lastStudied includes backfill", () => {
    const d = mkData({ entries: [entry("2026-11-01T12:00", "video", 60, { subtopicIds: ["1.1"], backfill: true })] });
    expect(lastStudied(d, TRACK, "1.1")).toBe("2026-11-01");
  });
});

describe("rankSubtopics", () => {
  it("weak unstudied topic outranks a strong one", () => {
    const d = mkData({ confidence: [conf("2026-12-01T00:00", "2.1", 4)] });
    const r = rankSubtopics(d, pack, track, T);
    expect(r.findIndex((x) => x.subtopicId === "2.2")).toBeLessThan(r.findIndex((x) => x.subtopicId === "2.1"));
    expect(r[0].reason).toMatch(/never studied/);
  });
  it("low practice-exam domain score raises priority", () => {
    // domains 5 and 6 have equal weight (15)
    const d = mkData({
      confidence: allConf("2026-12-01T00:00", 3),
      entries: [entry("2026-12-10T10:00", "practice-exam", 120, { domainScores: { "5": 50, "6": 90 } })],
    });
    const r = rankSubtopics(d, pack, track, T);
    const top5 = r.findIndex((x) => x.subtopicId.startsWith("5."));
    const top6 = r.findIndex((x) => x.subtopicId.startsWith("6."));
    expect(top5).toBeLessThan(top6);
  });
});

describe("computePace", () => {
  it("no date", () => {
    expect(computePace(mkData(), pack, track, T).status).toBe("no-date");
  });
  it("exam passed", () => {
    expect(computePace(mkData(), pack, { ...track, examDate: "2026-12-10" }, T).status).toBe("passed");
  });
  it("exam today has no NaN/Infinity", () => {
    const p = computePace(mkData(), pack, { ...track, examDate: T }, T);
    expect(p.daysLeft).toBe(0);
    expect(p.neededPerDay).toBe(p.gap);
    expect(Number.isFinite(p.neededPerDay!)).toBe(true);
  });
  it("all at target: gap 0, readiness 1", () => {
    const d = mkData({ confidence: allConf("2026-12-01T00:00", 4) });
    const p = computePace(d, pack, { ...track, examDate: "2026-12-25" }, T);
    expect(p.gap).toBe(0);
    expect(p.readiness).toBe(1);
    expect(p.status).toBe("ahead");
  });
  it("gap is weighted: everything at 0 with target 4 is 400", () => {
    const p = computePace(mkData(), pack, { ...track, examDate: "2026-12-25" }, T);
    expect(p.gap).toBeCloseTo(400);
    expect(p.daysLeft).toBe(14);
    expect(p.status).toBe("behind");
  });
});
