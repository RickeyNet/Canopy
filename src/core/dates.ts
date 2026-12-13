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
