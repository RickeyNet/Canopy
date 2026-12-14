import type { Day } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day of a Date or ISO/local timestamp string. */
export function localDay(d: Date | string): Day {
  const x = typeof d === "string" ? new Date(d) : d;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

/** Whole days from a to b (b - a). DST-safe: compares UTC midnights. */
export function daysBetween(a: Day, b: Day): number {
  const toUtc = (s: Day) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** Day n days after d (negative for before). */
export function addDays(d: Day, n: number): Day {
  const [y, m, dd] = d.split("-").map(Number);
  return localDay(new Date(y, m - 1, dd + n, 12));
}

/** Day n calendar months after d; a day the month lacks becomes its last day (Aug 31 + 6 months = Feb 28/29). */
export function addMonths(d: Day, n: number): Day {
  const [y, m, dd] = d.split("-").map(Number);
  const last = new Date(y, m - 1 + n + 1, 0, 12).getDate();
  return localDay(new Date(y, m - 1 + n, Math.min(dd, last), 12));
}

export function today(): Day {
  return localDay(new Date());
}

/** A typed "YYYY-MM-DD" (month and day may be one digit) as a Day, or null when it isn't a real date. */
export function parseDay(text: string): Day | null {
  const match = /^([1-9]\d{3})-(\d{1,2})-(\d{1,2})$/.exec(text.trim());
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const day = `${y}-${pad(m)}-${pad(d)}`;
  return localDay(new Date(y, m - 1, d, 12)) === day ? day : null;
}

/** d, or the bound it falls outside of. */
export function clampDay(d: Day, min?: Day, max?: Day): Day {
  return min && d < min ? min : max && d > max ? max : d;
}

/** The six Sunday-first weeks (42 days) a calendar shows for d's month. */
export function monthGrid(d: Day): Day[] {
  const [y, m] = d.split("-").map(Number);
  const first = new Date(y, m - 1, 1, 12);
  const start = addDays(localDay(first), -first.getDay());
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
