import { describe, expect, it } from "vitest";
import { backfillCourse, examChart, latestDomainScores, lineRuns, scoreTrend,suggestConfidence, trackEntries, trackSources } from "../../src/core/sources";
import { lastStudied } from "../../src/core/confidence";
import { computeStreak } from "../../src/core/streak";
import type { Source } from "../../src/core/types";
import { TRACK, entry, mkData } from "./fixtures";

const course: Source = {
  id: "cbt",
  trackId: TRACK,
  kind: "course",
  name: "CBT Nuggets SCOR",
  sections: [
    { id: "s1", name: "Intro", subtopicIds: ["1.1"] },
    { id: "s2", name: "Firewalls", subtopicIds: ["2.1", "2.8"] },
    { id: "s3", name: "ISE", subtopicIds: ["6.3"] },
  ],
};

describe("sources", () => {
  it("latestDomainScores takes newest score per domain", () => {
    const d = mkData({
      entries: [
        entry("2026-12-01T10:00", "practice-exam", 120, { sourceId: "boson", domainScores: { "1": 60, "2": 70 } }),
        entry("2026-12-08T10:00", "practice-exam", 120, { sourceId: "boson", domainScores: { "1": 80 } }),
      ],
    });
    expect(latestDomainScores(d, TRACK)).toEqual({ "1": 80, "2": 70 });
    expect(scoreTrend(d, "boson").map((t) => t.domainScores?.["1"])).toEqual([60, 80]);
  });

  it("backfillCourse makes one backfill video entry per section", () => {
    const es = backfillCourse(course, "2026-11-20", 45);
    expect(es).toHaveLength(3);
    expect(es.every((e) => e.backfill && e.type === "video" && e.minutes === 45 && e.sourceId === "cbt")).toBe(true);
    expect(es[1].subtopicIds).toEqual(["2.1", "2.8"]);
    const d = mkData({ entries: es });
    expect(lastStudied(d, TRACK, "6.3")).toBe("2026-11-20");
    expect(computeStreak(d, "2026-11-20", () => false).current).toBe(0);
  });

  it("suggestConfidence bands", () => {
    expect([55, 65, 75, 85, 95].map(suggestConfidence)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("examChart", () => {
  const domains = [{ id: "1", name: "One" }, { id: "2", name: "Two" }];
  const chartPack = { scoreScale: 1000, passingScore: 720, domains };

  it("lines up overall and per-domain scores by attempt, oldest first, with gaps as null", () => {
    const d = mkData({
      entries: [
        entry("2026-12-08T10:00", "practice-exam", 120, { sourceId: "boson", score: 810, domainScores: { "1": 80, "9": 50 } }),
        entry("2026-12-01T10:00", "practice-exam", 120, { sourceId: "boson", examLabel: "A", domainScores: { "1": 60, "2": 70 } }),
      ],
    });
    const c = examChart(scoreTrend(d, "boson"), chartPack);
    expect(c.attempts).toEqual([{ day: "2026-12-01", label: "A" }, { day: "2026-12-08", label: "" }]);
    expect(c.overall).toEqual([null, 810]);
    expect(c.domains).toEqual([
      { id: "1", name: "One", values: [60, 80] },
      { id: "2", name: "Two", values: [70, null] },
    ]);
    expect(c.max).toBe(1000);
    expect(c.passing).toBe(720);
  });

  it("is empty with no attempts and has no passing line when the pack has none", () => {
    const c = examChart([], { scoreScale: 900, domains });
    expect(c.attempts).toEqual([]);
    expect(c.overall).toEqual([]);
    expect(c.domains.map((x) => x.values)).toEqual([[], []]);
    expect(c.passing).toBeUndefined();
  });

  it("lineRuns breaks the line at attempts without a score", () => {
    expect(lineRuns([1, 2, null, 4, null, null, 7])).toEqual([[0, 1], [3], [6]]);
    expect(lineRuns([null, null])).toEqual([]);
    expect(lineRuns([])).toEqual([]);
  });
});

describe("trackSources", () => {
  it("returns only the sources of the given track", () => {
    const other: Source = { ...course, id: "other", trackId: "secplus-sy0-801" };
    const d = mkData({ sources: [course, other] });
    expect(trackSources(d, TRACK).map((s) => s.id)).toEqual(["cbt"]);
    expect(trackSources(d, "secplus-sy0-801").map((s) => s.id)).toEqual(["other"]);
    expect(trackSources(d, "none")).toEqual([]);
  });
});

describe("trackEntries", () => {
  // CP-12 review: History lists (and edits) only the active goal's sessions.
  it("returns only the track's entries", () => {
    const a = entry("2026-12-10T10:00", "read", 30);
    const b = entry("2026-12-10T11:00", "read", 30, { trackId: "sec" });
    const d = mkData({ entries: [a, b] });
    expect(trackEntries(d, TRACK)).toEqual([a]);
    expect(trackEntries(d, "sec")).toEqual([b]);
  });
});
