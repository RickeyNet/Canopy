import { confidenceAt } from "./confidence";
import { finishedCourses } from "./courses";
import { findPack } from "./packs";
import { findDegree } from "./packs/degrees";
import { localDay } from "./dates";
import { derivedTrophies } from "./paths";
import { QUEST_XP, questDone } from "./quests";
import { isCoursePack, type AppData, type EntryType, type LogEntry, type Profile } from "./types";

export const TYPE_MULT: Record<EntryType, number> = {
  lab: 1.5,
  "practice-exam": 1.5,
  quiz: 1.2,
  flashcards: 1.0,
  read: 0.8,
  video: 0.8,
  other: 0.5,
};
/** Minutes per type per day that earn XP (backfill exempt). */
export const DAILY_CAP_MINUTES = 120;
export const WEAK_BONUS = 1.25;
export const SCORE_BONUS_PER_POINT = 2;
export const SCORE_BONUS_CAP = 50;
/** One-time award per trophy: each earned cert and each derived trophy (CCNP Security). */
export const EARNED_CERT_XP = 500;
/** One-time award per course pack with every chapter ticked (ticking itself pays nothing). */
export const COURSE_TROPHY_XP = 250;
/** A course lesson ticked while studying (never one entered at onboarding): paid once per course and lesson. */
export const LESSON_XP = 10;
/** Lessons that pay XP per day, across courses: ticking a whole course's lessons at once can't farm XP. */
export const MAX_LESSONS_XP_PER_DAY = 10;
/** Degree courses: a passed course pays this much per `DEGREE_CUS_PER_AWARD` CUs, once (`degreeTrophyXp`). */
export const DEGREE_COURSE_XP = 100;
export const DEGREE_CUS_PER_AWARD = 3;
/**
 * Finished quests that pay XP per day, across all tracks. Each goal switch generates that track's
 * three quests, so without this cap switching goals would multiply quest XP.
 */
export const MAX_QUESTS_XP_PER_DAY = 3;

export interface XpContext {
  weakSubtopics: Set<string>;
  prevScoreSameSource?: number;
  minutesAlreadyCounted: number;
}

export function entryXp(e: LogEntry, ctx: XpContext): number {
  const counted = e.backfill ? e.minutes : Math.max(0, Math.min(e.minutes, DAILY_CAP_MINUTES - ctx.minutesAlreadyCounted));
  const weak = e.subtopicIds.some((id) => ctx.weakSubtopics.has(id));
  let xp = Math.round(counted * TYPE_MULT[e.type] * (weak ? WEAK_BONUS : 1));
  // A score with no minutes (entered at onboarding) is history only: no improvement bonus.
  if (e.type === "practice-exam" && e.minutes > 0 && e.score !== undefined && ctx.prevScoreSameSource !== undefined) {
    const gain = e.score - ctx.prevScoreSameSource;
    if (gain > 0) xp += Math.min(SCORE_BONUS_CAP, gain * SCORE_BONUS_PER_POINT);
  }
  return xp;
}

/** XP per entry id, derived from the whole log (so edits/deletes stay consistent). */
export function xpByEntry(data: AppData): Map<string, number> {
  const out = new Map<string, number>();
  const counted = new Map<string, number>();
  // Best score so far per source: alternating low/high attempts can't re-earn the bonus.
  const bestScore = new Map<string, number>();
  // Course tracks have no ratings, so their chapters are never "weak" (no WEAK_BONUS).
  const courseTracks = new Set(data.tracks.filter((t) => {
    const p = findPack(t.packId, data.customPacks);
    return !!p && isCoursePack(p);
  }).map((t) => t.id));
  const sorted = [...data.entries].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const e of sorted) {
    const key = `${localDay(e.at)}|${e.type}`;
    const weakSubtopics = courseTracks.has(e.trackId)
      ? new Set<string>()
      : new Set(e.subtopicIds.filter((id) => confidenceAt(data, e.trackId, id, e.at) <= 2));
    const prev = e.sourceId ? bestScore.get(e.sourceId) : undefined;
    out.set(e.id, entryXp(e, { weakSubtopics, prevScoreSameSource: prev, minutesAlreadyCounted: counted.get(key) ?? 0 }));
    if (!e.backfill) counted.set(key, (counted.get(key) ?? 0) + e.minutes);
    if (e.type === "practice-exam" && e.sourceId && e.score !== undefined) {
      bestScore.set(e.sourceId, Math.max(prev ?? -Infinity, e.score));
    }
  }
  return out;
}

/** Trophy XP: each distinct earned cert plus each derived trophy. Derived from the profile, never stored. */
export function trophyXp(profile: Profile): number {
  const earned = new Set(profile.earned.map((e) => e.packId));
  return (earned.size + derivedTrophies(profile.earned).length) * EARNED_CERT_XP;
}

/** Course trophy XP: each distinct finished course once, however many tracks finish it. Derived, never stored. */
export function courseTrophyXp(data: AppData): number {
  return finishedCourses(data).size * COURSE_TROPHY_XP;
}

/**
 * Lesson XP: each live-ticked lesson still ticked pays LESSON_XP once per course (however many tracks tick it), on the
 * day it was first ticked, at most MAX_LESSONS_XP_PER_DAY a day. Derived, never stored.
 */
export function lessonXp(data: AppData): number {
  const firstDay = new Map<string, string>();
  for (const t of data.tracks) {
    const pack = findPack(t.packId, data.customPacks);
    if (!pack || !isCoursePack(pack) || !t.lessonsDone) continue;
    for (const s of pack.subtopics) {
      for (const l of s.lessons ?? []) {
        const tick = t.lessonsDone[l.id];
        if (!tick?.live) continue;
        const key = `${pack.id}|${l.id}`;
        const was = firstDay.get(key);
        if (was === undefined || tick.on < was) firstDay.set(key, tick.on);
      }
    }
  }
  const perDay = new Map<string, number>();
  for (const day of firstDay.values()) perDay.set(day, (perDay.get(day) ?? 0) + 1);
  let paid = 0;
  for (const n of perDay.values()) paid += Math.min(n, MAX_LESSONS_XP_PER_DAY);
  return paid * LESSON_XP;
}

/** One passed degree course's trophy: 100 XP per 3 CUs, rounded (a 4-CU course pays 133). */
export const degreeCourseXp = (cus: number) => Math.round((DEGREE_COURSE_XP * cus) / DEGREE_CUS_PER_AWARD);

/**
 * Degree trophy XP: each distinct passed course once, across every degree track kept (a program switch carries
 * courses over, so the same course sits in two tracks). A course is the school plus its first code (`via` on a
 * carried course). Transferred and in-progress courses pay nothing. Derived, never stored.
 */
export function degreeTrophyXp(data: AppData): number {
  const paid = new Map<string, number>();
  for (const t of data.degrees) {
    const pack = findDegree(t.packId, data.customDegrees);
    if (!pack) continue;
    for (const c of pack.courses) {
      const s = t.courses[c.code];
      if (s?.status !== "passed") continue;
      const key = `${pack.school}|${(s.via ?? c.code).toLowerCase()}`;
      if (!paid.has(key)) paid.set(key, degreeCourseXp(c.cus));
    }
  }
  let sum = 0;
  for (const v of paid.values()) sum += v;
  return sum;
}

/** The user's XP across every track: sessions, finished quests, cert, course and degree-course trophies. */
export function totalXp(data: AppData): number {
  let sum = 0;
  for (const v of xpByEntry(data).values()) sum += v;
  return sum + paidQuests(data).size * QUEST_XP + lessonXp(data) + trophyXp(data.profile) + courseTrophyXp(data) + degreeTrophyXp(data);
}

/** Ids of finished quests that pay QUEST_XP: the first MAX_QUESTS_XP_PER_DAY finished each day, in stored order. */
export function paidQuests(data: AppData): Set<string> {
  const perDay = new Map<string, number>();
  const out = new Set<string>();
  for (const q of data.quests) {
    const n = perDay.get(q.day) ?? 0;
    if (n >= MAX_QUESTS_XP_PER_DAY || !questDone(q, data)) continue;
    perDay.set(q.day, n + 1);
    out.add(q.id);
  }
  return out;
}

/** Cost to go from level n to n+1. */
export const levelCost = (n: number) => Math.round(100 * Math.pow(n, 1.5));

export function levelFor(xp: number): { level: number; intoLevel: number; levelSize: number } {
  let level = 1;
  let left = xp;
  while (left >= levelCost(level)) {
    left -= levelCost(level);
    level++;
  }
  return { level, intoLevel: left, levelSize: levelCost(level) };
}

const TITLES = ["Recruit", "Apprentice", "Analyst", "Defender", "Specialist", "Engineer", "Architect", "Sentinel", "Guardian", "Legend"];
/** Named tier: a new title every 3 levels. */
export function levelTitle(level: number): string {
  return TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 3))];
}
