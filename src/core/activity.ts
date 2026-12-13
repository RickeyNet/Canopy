/** The activity heatmap: minutes studied and worked per local day, the year grid and its colour steps. */
import { addDays, localDay } from "./dates";
import { sessionMinutes } from "./focus";
import type { AppData, Day } from "./types";

export type ActivityMode = "study" | "work" | "all";
export const ACTIVITY_MODES: ActivityMode[] = ["study", "work", "all"];

export interface DayMinutes {
  study: number;
  work: number;
}

export const HEAT_WEEKS = 53;
/** Lowest minutes of colour steps 1 to 4; step 0 is a day with nothing. */
export const HEAT_STEPS = [1, 30, 60, 120];

/**
 * Study minutes are the log entries of every track (study focus rounds log one), without backfill, as for
 * streaks. Work minutes are the completed work rounds. Free rounds are neither.
 */
export function dailyMinutes(data: Pick<AppData, "entries" | "focusSessions">): Map<Day, DayMinutes> {
  const out = new Map<Day, DayMinutes>();
  const add = (at: string, kind: keyof DayMinutes, minutes: number) => {
    if (minutes <= 0) return;
    const day = localDay(at);
    const m = out.get(day) ?? { study: 0, work: 0 };
    out.set(day, { ...m, [kind]: m[kind] + minutes });
  };
  for (const e of data.entries) if (!e.backfill) add(e.at, "study", e.minutes);
  for (const s of data.focusSessions) if (s.kind === "work" && s.completed) add(s.end, "work", sessionMinutes(s));
  return out;
}

export function minutesFor(m: DayMinutes | undefined, mode: ActivityMode): number {
  if (!m) return 0;
  return mode === "all" ? m.study + m.work : m[mode];
}

export function heatLevel(minutes: number): number {
  return HEAT_STEPS.filter((s) => minutes >= s).length;
}

/** The last HEAT_WEEKS weeks, Sunday first, oldest first. The last one stops at today. */
export function heatWeeks(today: Day): Day[][] {
  const [y, m, d] = today.split("-").map(Number);
  const weekday = new Date(y, m - 1, d, 12).getDay();
  const first = addDays(today, -weekday - 7 * (HEAT_WEEKS - 1));
  const count = 7 * (HEAT_WEEKS - 1) + weekday + 1;
  return Array.from({ length: HEAT_WEEKS }, (_, w) =>
    Array.from({ length: Math.min(7, count - w * 7) }, (_, i) => addDays(first, w * 7 + i)));
}
