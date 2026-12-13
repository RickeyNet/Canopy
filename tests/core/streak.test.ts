import { describe, expect, it } from "vitest";
import { computeStreak } from "../../src/core/streak";
import { addDays } from "../../src/core/dates";
import { entry, mkData } from "./fixtures";

const noQuests = () => false;
const days = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));
const study = (ds: string[], minutes = 20) => ds.map((d) => entry(`${d}T10:00`, "read", minutes));

describe("computeStreak", () => {
  it("consecutive days", () => {
    const d = mkData({ entries: study(days("2026-12-01", 3)) });
    expect(computeStreak(d, "2026-12-03", noQuests)).toMatchObject({ current: 3, best: 3, activeToday: true });
  });
  it("midnight boundary counts two days", () => {
    const d = mkData({ entries: [entry("2026-12-01T23:50", "read", 20), entry("2026-12-02T00:10", "read", 20)] });
    expect(computeStreak(d, "2026-12-02", noQuests).current).toBe(2);
  });
  it("under 15 minutes and backfill don't count", () => {
    const d = mkData({ entries: [entry("2026-12-01T10:00", "read", 10), entry("2026-12-01T11:00", "video", 300, { backfill: true })] });
    expect(computeStreak(d, "2026-12-01", noQuests).current).toBe(0);
  });
  it("quest completion makes a day active", () => {
    expect(computeStreak(mkData(), "2026-12-01", (d) => d === "2026-12-01").current).toBe(1);
  });
  it("a freeze covers one missed day", () => {
    const ds = [...days("2026-12-01", 7), "2026-12-09"];
    const r = computeStreak(mkData({ entries: study(ds) }), "2026-12-09", noQuests);
    expect(r).toMatchObject({ current: 8, freezes: 0 });
  });
  it("two missed days break the streak", () => {
    const ds = [...days("2026-12-01", 7), "2026-12-10"];
    const r = computeStreak(mkData({ entries: study(ds) }), "2026-12-10", noQuests);
    expect(r).toMatchObject({ current: 1, best: 7 });
  });
  it("a typo year far in the past doesn't hang", () => {
    const d = mkData({ entries: [entry("0202-01-01T10:00", "read", 20), ...study(["2026-12-11"])] });
    const t0 = Date.now();
    expect(computeStreak(d, "2026-12-11", noQuests).current).toBe(1);
    expect(Date.now() - t0).toBeLessThan(500);
  });
  it("today not yet active keeps yesterday's chain", () => {
    const d = mkData({ entries: study(days("2026-12-01", 3)) });
    expect(computeStreak(d, "2026-12-04", noQuests)).toMatchObject({ current: 3, activeToday: false });
  });
});
