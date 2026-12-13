import { confidenceAt, currentConfidence, lastStudied } from "./confidence";
import { addDays, daysBetween } from "./dates";
import { latestDomainScores } from "./sources";
import type { AppData, CertTrack, Day, Pack } from "./types";

export interface Ranked {
  subtopicId: string;
  score: number;
  reason: string;
}

/** Weight of one subtopic: its domain's weight split evenly across the domain. */
export function subtopicWeight(pack: Pack, subtopicId: string): number {
  const s = pack.subtopics.find((x) => x.id === subtopicId)!;
  const d = pack.domains.find((x) => x.id === s.domainId)!;
  const n = pack.subtopics.filter((x) => x.domainId === d.id).length;
  return d.weight / n;
}

/**
 * Priority of each subtopic, highest first:
 * weight/100 x (5 - confidence) x staleness x practice-exam evidence.
 */
export function rankSubtopics(data: AppData, pack: Pack, track: CertTrack, today: Day): Ranked[] {
  const scores = latestDomainScores(data, track.id);
  const ranked = pack.subtopics.map((s) => {
    const domain = pack.domains.find((d) => d.id === s.domainId)!;
    const conf = currentConfidence(data, track.id, s.id);
    const last = lastStudied(data, track.id, s.id);
    const days = last ? Math.max(0, daysBetween(last, today)) : undefined;
    const staleness = days === undefined ? 2 : 1 + Math.min(days, 14) / 14;
    const pct = scores[s.domainId];
    const evidence = pct === undefined ? 1 : 1 + (1 - pct / 100);
    const parts = [`confidence ${conf}/5`, days === undefined ? "never studied" : `${days}d since studied`];
    if (pct !== undefined) parts.push(`practice ${pct}%`);
    return {
      subtopicId: s.id,
      score: (domain.weight / 100) * (5 - conf) * staleness * evidence,
      reason: parts.join(", "),
    };
  });
  return ranked.sort((a, b) => b.score - a.score);
}

export type PaceStatus = "no-date" | "passed" | "ahead" | "on-pace" | "behind";

export interface Pace {
  status: PaceStatus;
  daysLeft?: number;
  /** Weighted confidence points still needed to reach target (max 100 x target). */
  gap: number;
  neededPerDay?: number;
  gainedPerDayLast7: number;
  /** 0..1: share of the weighted target reached. */
  readiness: number;
}

export function computePace(data: AppData, pack: Pack, track: CertTrack, today: Day): Pace {
  const target = track.targetConfidence;
  const weekStart = `${addDays(today, -7)}T23:59:59`;
  let gap = 0;
  let gained = 0;
  for (const s of pack.subtopics) {
    const w = subtopicWeight(pack, s.id);
    const now = Math.min(target, currentConfidence(data, track.id, s.id));
    // A rating entered at onboarding this week is where the week started, not a gain.
    const start = data.confidence.find((e) => e.baseline && e.trackId === track.id && e.subtopicId === s.id && Date.parse(e.at) > Date.parse(weekStart));
    const before = Math.min(target, start ? start.value : confidenceAt(data, track.id, s.id, weekStart));
    gap += w * (target - now);
    gained += w * (now - before);
  }
  gap = Math.max(0, gap);
  const gainedPerDayLast7 = gained / 7;
  const readiness = target > 0 ? 1 - gap / (100 * target) : 1;
  const base = { gap, gainedPerDayLast7, readiness };
  if (!track.examDate) return { status: "no-date", ...base };
  const daysLeft = daysBetween(today, track.examDate);
  if (daysLeft < 0) return { status: "passed", daysLeft, ...base };
  const neededPerDay = gap / Math.max(1, daysLeft);
  let status: PaceStatus;
  if (gap === 0 || gainedPerDayLast7 >= 1.2 * neededPerDay) status = "ahead";
  else if (gainedPerDayLast7 >= 0.9 * neededPerDay) status = "on-pace";
  else status = "behind";
  return { status, daysLeft, neededPerDay, ...base };
}
