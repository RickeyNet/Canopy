import { describe, expect, it } from "vitest";
import { dailyMinutes, heatLevel, heatWeeks, minutesFor } from "../../src/core/activity";
import type { FocusSession } from "../../src/core/types";
import { entry, mkData } from "./fixtures";

const round = (end: string, minutes: number, extra: Partial<FocusSession> = {}): FocusSession => {
  const t = new Date(end);
  return {
    id: end, kind: "work", completed: true,
    start: new Date(t.getTime() - minutes * 60_000).toISOString(), end: t.toISOString(), ...extra,
  };
};

describe("dailyMinutes", () => {
  it("adds study entries of every track and completed work rounds per local day", () => {
    const m = dailyMinutes(mkData({
      entries: [
        entry("2026-12-03T09:00", "read", 45), entry("2026-12-03T23:50", "lab", 30, { trackId: "other" }),
        entry("2026-12-04T00:10", "video", 20),
      ],
      focusSessions: [round("2026-12-03T11:00", 25), round("2026-12-03T15:00", 25)],
    }));
    expect(m.get("2026-12-03")).toEqual({ study: 75, work: 50 });
    expect(m.get("2026-12-04")).toEqual({ study: 20, work: 0 });
  });
  it("leaves out backfill entries, as streaks do", () => {
    const m = dailyMinutes(mkData({ entries: [entry("2026-12-03T12:00", "video", 300, { backfill: true })] }));
    expect(m.size).toBe(0);
  });
  it("leaves out unfinished and free rounds, and doesn't count a study round twice", () => {
    const m = dailyMinutes(mkData({
      entries: [entry("2026-12-03T10:00", "read", 25)],
      focusSessions: [
        round("2026-12-03T10:00", 25, { kind: "study" }), round("2026-12-03T11:00", 25, { kind: "free" }),
        round("2026-12-03T12:00", 25, { completed: false }),
      ],
    }));
    expect(m.get("2026-12-03")).toEqual({ study: 25, work: 0 });
  });
  it("picks the minutes of one mode", () => {
    const day = { study: 75, work: 50 };
    expect([minutesFor(day, "study"), minutesFor(day, "work"), minutesFor(day, "all")]).toEqual([75, 50, 125]);
    expect(minutesFor(undefined, "all")).toBe(0);
  });
});

describe("heatWeeks", () => {
  it("is 53 Sunday-first weeks ending with today's, with no future days", () => {
    const weeks = heatWeeks("2026-12-09"); // a Wednesday
    expect(weeks).toHaveLength(53);
    expect(weeks[0]).toHaveLength(7);
    expect(weeks[0][0]).toBe("2025-12-07");
    expect(weeks[52]).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"]);
    expect(new Set(weeks.flat()).size).toBe(52 * 7 + 4);
  });
});

describe("heatLevel", () => {
  it("steps at 1, 30, 60 and 120 minutes", () => {
    expect([0, 1, 29, 30, 59, 60, 119, 120, 600].map(heatLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});
