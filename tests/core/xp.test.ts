import { describe, expect, it } from "vitest";
import { DEGREE_COURSE_XP, MAX_QUESTS_XP_PER_DAY, degreeCourseXp, degreeTrophyXp, entryXp, levelFor, paidQuests, totalXp, xpByEntry } from "../../src/core/xp";
import { QUEST_XP } from "../../src/core/quests";
import type { Quest } from "../../src/core/types";
import { allConf, conf, entry, mkData, pack } from "./fixtures";

const ctx = { weakSubtopics: new Set<string>(), minutesAlreadyCounted: 0 };

describe("entryXp", () => {
  it("applies type multiplier", () => {
    expect(entryXp(entry("2026-12-10T10:00", "lab", 60), ctx)).toBe(90);
  });
  it("weak-topic bonus", () => {
    const e = entry("2026-12-10T10:00", "read", 60, { subtopicIds: ["1.1"] });
    expect(entryXp(e, { ...ctx, weakSubtopics: new Set(["1.1"]) })).toBe(60);
  });
  it("daily cap per type", () => {
    const e = entry("2026-12-10T10:00", "read", 90);
    expect(entryXp(e, { ...ctx, minutesAlreadyCounted: 90 })).toBe(24);
    expect(entryXp(e, { ...ctx, minutesAlreadyCounted: 200 })).toBe(0);
  });
  it("backfill ignores cap", () => {
    const e = entry("2026-12-01T12:00", "video", 600, { backfill: true });
    expect(entryXp(e, { ...ctx, minutesAlreadyCounted: 500 })).toBe(480);
  });
  it("practice-exam improvement bonus capped at 50", () => {
    const e = entry("2026-12-10T10:00", "practice-exam", 60, { score: 820 });
    expect(entryXp(e, { ...ctx, prevScoreSameSource: 780 })).toBe(140);
    expect(entryXp(e, { ...ctx, prevScoreSameSource: 815 })).toBe(100);
    expect(entryXp(e, { ...ctx, prevScoreSameSource: 900 })).toBe(90);
  });
});

describe("totalXp", () => {
  it("applies cap across same-day entries and drops when entries are deleted", () => {
    const a = entry("2026-12-10T09:00", "read", 90);
    const b = entry("2026-12-10T18:00", "read", 90);
    const d = mkData({ entries: [a, b], confidence: allConf("2026-12-01T00:00", 5) });
    expect(totalXp(d)).toBe(72 + 24);
    expect(totalXp({ ...d, entries: [b] })).toBe(72);
  });
  it("weak bonus uses confidence at entry time, not now", () => {
    const e = entry("2026-12-10T10:00", "read", 60, { subtopicIds: ["1.1"] });
    const d = mkData({
      entries: [e],
      confidence: [...allConf("2026-12-01T00:00", 1), conf("2026-12-11T00:00", "1.1", 5)],
    });
    expect(totalXp(d)).toBe(60);
  });
  it("score bonus compares to best previous score, so alternating scores can't farm it", () => {
    const ex = (at: string, score: number) => entry(at, "practice-exam", 1, { sourceId: "boson", score });
    const d = mkData({ entries: [ex("2026-12-01T10:00", 0), ex("2026-12-02T10:00", 25), ex("2026-12-03T10:00", 0), ex("2026-12-04T10:00", 25)] });
    // 1 min x 1.5 x 1.0 = 2 XP base each; only the first improvement earns +50
    expect(totalXp(d)).toBe(2 + 52 + 2 + 2);
  });
  it("confidence changes alone give no XP", () => {
    expect(totalXp(mkData({ confidence: allConf("2026-12-10T00:00", 5) }))).toBe(0);
  });
});

describe("levelFor", () => {
  it("level curve", () => {
    expect(levelFor(0)).toEqual({ level: 1, intoLevel: 0, levelSize: 100 });
    expect(levelFor(100)).toEqual({ level: 2, intoLevel: 0, levelSize: 283 });
    expect(levelFor(99).level).toBe(1);
  });
});

describe("quest XP across tracks", () => {
  // CP-12 review: switching goals generates a fresh set of quests per track, so quest XP is capped per day.
  const sub = pack.subtopics.find((s) => s.domainId === "1")!.id;
  const ids = ["a", "b", "c", "d"];
  const quest = (trackId: string, day: string): Quest => ({
    id: `${day}-${trackId}-domain-minutes`, day, trackId, kind: "domain-minutes", domainId: "1", target: 30, label: "x",
  });
  const data = (days: string[]) => mkData({
    tracks: ids.map((id) => ({ id, packId: pack.id, targetConfidence: 4 })),
    quests: days.flatMap((day) => ids.map((id) => quest(id, day))),
    entries: days.flatMap((day) => ids.map((id) => entry(`${day}T10:00`, "lab", 30, { trackId: id, subtopicIds: [sub] }))),
  });
  const sessionXp = (d: ReturnType<typeof mkData>) => [...xpByEntry(d).values()].reduce((a, b) => a + b, 0);

  it("pays for at most MAX_QUESTS_XP_PER_DAY finished quests a day, whatever the number of tracks", () => {
    const d = data(["2026-12-10"]);
    expect(totalXp(d) - sessionXp(d)).toBe(MAX_QUESTS_XP_PER_DAY * QUEST_XP);
    expect([...paidQuests(d)]).toEqual(d.quests.slice(0, MAX_QUESTS_XP_PER_DAY).map((q) => q.id));
  });
  it("the cap is per day", () => {
    const d = data(["2026-12-10", "2026-12-11"]);
    expect(totalXp(d) - sessionXp(d)).toBe(2 * MAX_QUESTS_XP_PER_DAY * QUEST_XP);
  });
});

describe("degreeTrophyXp", () => {
  const passed = (on: string, via?: string) => ({ status: "passed" as const, on, ...(via ? { via } : {}) });
  it("pays 100 XP per 3 CUs for each passed course, none for transferred or in progress", () => {
    const d = mkData({
      degrees: [{
        id: "wgu-bscsia", packId: "wgu-bscsia", terms: [],
        // D325 Networks 4 CUs, D315 Network and Security - Foundations 3 CUs.
        courses: { D325: passed("2026-11-01"), D315: passed("2026-10-01"), D316: { status: "transferred" }, D317: { status: "in-progress" } },
      }],
    });
    expect(degreeCourseXp(3)).toBe(DEGREE_COURSE_XP);
    expect(degreeCourseXp(4)).toBe(133);
    expect(degreeTrophyXp(d)).toBe(133 + 100);
    expect(totalXp(d)).toBe(233);
  });
  it("counts a course once, however many programs it is passed in (a program switch never stacks)", () => {
    const d = mkData({
      degrees: [
        { id: "a", packId: "wgu-bscsia", terms: [], courses: { D315: passed("2026-10-01"), E071: passed("2026-10-02") } },
        // Kept after a switch: the same D315, and C958 carried over from another code.
        { id: "b", packId: "wgu-bscs", terms: [], courses: { D315: passed("2026-10-01"), C958: passed("2026-10-02", "E067") } },
        { id: "c", packId: "wgu-bsswe", terms: [], courses: { E067: passed("2026-10-02") } },
      ],
    });
    // D315 (3) + E071 (3) + E067/C958 once (4).
    expect(degreeTrophyXp(d)).toBe(100 + 100 + 133);
  });
});
