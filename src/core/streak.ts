import { addDays, localDay } from "./dates";
import type { AppData, Day } from "./types";

export const STREAK_MIN_MINUTES = 15;
export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 2;
const MAX_LOOKBACK_DAYS = 1100;

export interface Streak {
  current: number;
  best: number;
  freezes: number;
  activeToday: boolean;
}

/**
 * A day is active with >= 15 non-backfill minutes or a completed quest.
 * Every 7 consecutive active days earn a freeze (max 2); a freeze covers one missed day.
 * Today being inactive does not break the chain until the day is over.
 */
export function computeStreak(data: AppData, today: Day, questDone: (d: Day) => boolean): Streak {
  const minutes = new Map<Day, number>();
  for (const e of data.entries) {
    if (e.backfill) continue;
    const d = localDay(e.at);
    minutes.set(d, (minutes.get(d) ?? 0) + e.minutes);
  }
  // Walk at most ~3 years back: a typo year must not loop for hundreds of thousands of days.
  const floor = addDays(today, -MAX_LOOKBACK_DAYS);
  let start = today;
  for (const d of [...minutes.keys(), ...data.quests.map((q) => q.day)]) if (d < start && d >= floor) start = d;

  let current = 0, best = 0, freezes = 0, run = 0;
  let activeToday = false;
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const active = (minutes.get(d) ?? 0) >= STREAK_MIN_MINUTES || questDone(d);
    if (active) {
      current++;
      run++;
      if (run % FREEZE_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
      best = Math.max(best, current);
      if (d === today) activeToday = true;
    } else if (d === today) {
      // still time today
    } else if (current > 0 && freezes > 0) {
      freezes--;
      run = 0;
    } else {
      current = 0;
      run = 0;
      freezes = 0;
    }
  }
  return { current, best, freezes, activeToday };
}
