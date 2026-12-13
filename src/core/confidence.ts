import { localDay } from "./dates";
import type { AppData, Day } from "./types";

const t = (iso: string) => Date.parse(iso);

/** Confidence (0-5) of a track's subtopic as of a timestamp (inclusive). Default 0. */
export function confidenceAt(data: AppData, trackId: string, subtopicId: string, at: string): number {
  let best: { at: number; value: number } | undefined;
  const limit = t(at);
  for (const ev of data.confidence) {
    if (ev.trackId !== trackId || ev.subtopicId !== subtopicId) continue;
    const ts = t(ev.at);
    if (ts <= limit && (!best || ts >= best.at)) best = { at: ts, value: ev.value };
  }
  return best?.value ?? 0;
}

/** Confidence just before a timestamp (exclusive). */
export function confidenceBefore(data: AppData, trackId: string, subtopicId: string, at: string): number {
  return confidenceAt(data, trackId, subtopicId, new Date(t(at) - 1).toISOString());
}

export function currentConfidence(data: AppData, trackId: string, subtopicId: string): number {
  return confidenceAt(data, trackId, subtopicId, "9999-12-31T23:59:59Z");
}

/** Last local day any of the track's entries (backfill included) touched the subtopic. */
export function lastStudied(data: AppData, trackId: string, subtopicId: string): Day | undefined {
  let last: string | undefined;
  for (const e of data.entries) {
    if (e.trackId !== trackId || !e.subtopicIds.includes(subtopicId)) continue;
    if (!last || t(e.at) > t(last)) last = e.at;
  }
  return last ? localDay(last) : undefined;
}
