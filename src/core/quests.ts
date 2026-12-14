import { confidenceBefore } from "./confidence";
import { daysBetween, localDay } from "./dates";
import { rankSubtopics } from "./nextSteps";
import { findPack, packOfTrack } from "./packs";
import { isCoursePack, type AppData, type CertPack, type CertTrack, type CoursePack, type Day, type Pack, type Quest } from "./types";

export const QUEST_XP = 50;
/** Quests a day in all, shared by the active tracks. */
export const QUESTS_PER_DAY = 3;
const COURSE_MINUTES = 30;
/** A cert whose exam is this many days away or fewer takes the whole day's plan (`examFocus`). */
export const EXAM_FOCUS_DAYS = 14;

/**
 * A cert's daily study and lab minutes, growing as its exam nears: 30 and 20 normally, 60 and 30 within
 * EXAM_FOCUS_DAYS, 90 and 45 in the final week.
 */
export function certTargets(track: CertTrack, today: Day): { minutes: number; lab: number } {
  const left = track.examDate ? daysBetween(today, track.examDate) : undefined;
  if (left === undefined || left < 0 || left > EXAM_FOCUS_DAYS) return { minutes: 30, lab: 20 };
  return left <= 7 ? { minutes: 90, lab: 45 } : { minutes: 60, lab: 30 };
}

/**
 * The active cert with the nearest exam, when it is today or within EXAM_FOCUS_DAYS: it gets every quest of the day.
 * Ties go to the one first in Today's order.
 */
export function examFocus(data: AppData, today: Day): { track: CertTrack; daysLeft: number } | undefined {
  let best: { track: CertTrack; daysLeft: number } | undefined;
  for (const id of data.profile.activeTrackIds ?? []) {
    const track = data.tracks.find((t) => t.id === id);
    const pack = track && findPack(track.packId, data.customPacks);
    if (!track?.examDate || !pack || isCoursePack(pack)) continue;
    const daysLeft = daysBetween(today, track.examDate);
    if (daysLeft >= 0 && daysLeft <= EXAM_FOCUS_DAYS && (!best || daysLeft < best.daysLeft)) best = { track, daysLeft };
  }
  return best;
}

/**
 * A track's quests for the day, best first. The day's plan (`dayQuests`) takes the first one or more of them.
 * A cert gets three from its next-step ranking; a course gets "finish a chapter", "30 minutes on it" and "finish 2 chapters".
 */
export function generateQuests(data: AppData, pack: Pack, track: CertTrack, today: Day): Quest[] {
  return isCoursePack(pack) ? courseQuests(pack, track, today) : certQuests(data, pack, track, today);
}

function certQuests(data: AppData, pack: CertPack, track: CertTrack, today: Day): Quest[] {
  const ranked = rankSubtopics(data, pack, track, today);
  const domainOf = (id: string) => pack.subtopics.find((s) => s.id === id)!.domainId;
  const d1 = domainOf(ranked[0].subtopicId);
  const d2 = domainOf(ranked.find((r) => domainOf(r.subtopicId) !== d1)?.subtopicId ?? ranked[0].subtopicId);
  const base = { day: today, trackId: track.id };
  const { minutes, lab } = certTargets(track, today);
  return [
    { ...base, id: `${today}-${track.id}-domain-minutes`, kind: "domain-minutes", domainId: d1, target: minutes, label: minutesLabel(pack, d1, minutes) },
    { ...base, id: `${today}-${track.id}-domain-lab`, kind: "domain-lab", domainId: d2, target: lab, label: labLabel(pack, d2, lab) },
    { ...base, id: `${today}-${track.id}-raise-weak`, kind: "raise-weak", target: 1, label: "Study a weak topic (rated 0-2), then raise its rating" },
  ];
}

const domainName = (pack: CertPack, id: string) => `${id}.0 ${pack.domains.find((d) => d.id === id)?.name ?? ""}`.trim();
const minutesLabel = (pack: CertPack, domainId: string, n: number) => `Study ${domainName(pack, domainId)} for ${n} min`;
const labLabel = (pack: CertPack, domainId: string, n: number) => `Lab ${n}+ min in ${domainName(pack, domainId)}`;

function courseQuests(pack: CoursePack, track: CertTrack, today: Day): Quest[] {
  const base = { day: today, trackId: track.id };
  return [
    { ...base, id: `${today}-${track.id}-course-chapter`, kind: "course-chapter", target: 1, label: `Finish a chapter of ${pack.name}` },
    { ...base, id: `${today}-${track.id}-course-minutes`, kind: "course-minutes", target: COURSE_MINUTES, label: `${COURSE_MINUTES} minutes on ${pack.name}` },
    { ...base, id: `${today}-${track.id}-course-chapter-2`, kind: "course-chapter", target: 2, label: `Finish 2 chapters of ${pack.name}` },
  ];
}

/**
 * How many of the day's QUESTS_PER_DAY quests each active track gets, in Today's order: one each, round-robin.
 * One track gets all three; two get 2 and 1; with more than three, three tracks get one each, and which three
 * moves along by three each day so every track has its turn. A cert in exam focus (`focusId`) gets all of them.
 */
export function questSlots(trackIds: string[], today: Day, focusId?: string): Map<string, number> {
  const out = new Map<string, number>();
  if (focusId) return out.set(focusId, QUESTS_PER_DAY);
  const n = trackIds.length;
  if (!n) return out;
  const start = n > QUESTS_PER_DAY ? (((daysBetween("2000-01-01", today) * QUESTS_PER_DAY) % n) + n) % n : 0;
  for (let i = 0; i < QUESTS_PER_DAY; i++) {
    const id = trackIds[(start + i) % n];
    out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

/**
 * The quests to add for the day: each active track in the plan that has none yet gets its share.
 * A track that already has quests that day keeps them, so switching goals mid-day never re-rolls them.
 */
export function dayQuests(data: AppData, today: Day): Quest[] {
  const out: Quest[] = [];
  for (const [trackId, count] of questSlots(data.profile.activeTrackIds ?? [], today, examFocus(data, today)?.track.id)) {
    const track = data.tracks.find((t) => t.id === trackId);
    const pack = track && findPack(track.packId, data.customPacks);
    if (!track || !pack || data.quests.some((q) => q.day === today && q.trackId === trackId)) continue;
    out.push(...generateQuests(data, pack, track, today).slice(0, count));
  }
  return out;
}

/**
 * All quests with the day planned. Without exam focus that only adds what `dayQuests` gives. In exam focus the day's
 * quests are the focused cert's: quests of other tracks with no progress yet are dropped (started ones stay), the
 * focused cert's missing ones are added, and its unfinished ones get the day's targets. Returns `data.quests` itself
 * when nothing changes.
 */
export function planDay(data: AppData, today: Day): Quest[] {
  const focus = examFocus(data, today);
  const add = dayQuests(data, today);
  if (!focus) return add.length ? [...data.quests, ...add] : data.quests;
  const pack = findPack(focus.track.packId, data.customPacks) as CertPack;
  const fresh = generateQuests(data, pack, focus.track, today).slice(0, QUESTS_PER_DAY);
  const { minutes, lab } = certTargets(focus.track, today);
  let changed = false;
  const out: Quest[] = [];
  for (const q of data.quests) {
    if (q.day !== today) { out.push(q); continue; }
    if (q.trackId !== focus.track.id) {
      const p = packOfTrack(data, q.trackId);
      if (p && questProgress(q, data, p).value > 0) out.push(q);
      else changed = true;
      continue;
    }
    // The focused cert's own: raise the target of an unfinished one, keeping its domain and progress.
    const target = q.kind === "domain-minutes" ? minutes : q.kind === "domain-lab" ? lab : q.target;
    if (target > q.target && !questProgress(q, data, pack).done && q.domainId !== undefined) {
      const label = q.kind === "domain-minutes" ? minutesLabel(pack, q.domainId, target) : labLabel(pack, q.domainId, target);
      out.push({ ...q, target, label });
      changed = true;
    } else out.push(q);
  }
  for (const q of fresh) {
    if (out.some((x) => x.id === q.id)) continue;
    out.push(q);
    changed = true;
  }
  return changed ? out : data.quests;
}

/** Progress of a quest. Only entries and ratings of the quest's own track count. */
export function questProgress(q: Quest, data: AppData, pack: Pack): { value: number; done: boolean } {
  let value = 0;
  const entries = data.entries.filter((e) => e.trackId === q.trackId && !e.backfill && localDay(e.at) === q.day);
  if (q.kind === "raise-weak") {
    // Re-rating alone must not pay: the topic must also have been studied (non-backfill) that day.
    const studied = new Set(entries.flatMap((e) => e.subtopicIds));
    for (const ev of data.confidence) {
      if (ev.trackId !== q.trackId || localDay(ev.at) !== q.day || !studied.has(ev.subtopicId)) continue;
      const prev = confidenceBefore(data, q.trackId, ev.subtopicId, ev.at);
      if (prev <= 2 && ev.value > prev) value = 1;
    }
  } else if (q.kind === "course-chapter") {
    // Ticking alone must not pay: the chapter must also have been studied (non-backfill) that day.
    // "Done up to" ticks have no sessions, so they never count.
    const studied = new Set(entries.flatMap((e) => e.subtopicIds));
    const ticked = data.tracks.find((t) => t.id === q.trackId)?.chaptersDone ?? {};
    value = Object.entries(ticked).filter(([id, day]) => day === q.day && studied.has(id)).length;
  } else if (q.kind === "course-minutes") {
    value = entries.reduce((sum, e) => sum + e.minutes, 0);
  } else {
    const inDomain = new Set(pack.subtopics.filter((s) => s.domainId === q.domainId).map((s) => s.id));
    for (const e of entries) {
      if (q.kind === "domain-lab" && e.type !== "lab") continue;
      if (e.subtopicIds.some((id) => inDomain.has(id))) value += e.minutes;
    }
  }
  return { value, done: value >= q.target };
}

/** Progress of a quest, looking up its track's pack. Unknown track: never done. */
export function questDone(q: Quest, data: AppData): boolean {
  const pack = packOfTrack(data, q.trackId);
  return !!pack && questProgress(q, data, pack).done;
}

/** True if a study quest (minutes, lab or chapter) on any track is done that day. The streak is the user's, across tracks. */
export function questDoneOn(data: AppData): (d: Day) => boolean {
  return (d) => data.quests.some((q) => q.day === d && q.kind !== "raise-weak" && questDone(q, data));
}
