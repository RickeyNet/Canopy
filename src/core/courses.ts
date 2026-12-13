/** Course tracks: chapter progress, "next chapter", "Done up to", finished courses and course paths. */
import { findPack, listPacks } from "./packs";
import { isCoursePack, type AppData, type CertTrack, type CoursePack, type Day, type Pack } from "./types";

export interface CourseProgress {
  done: number;
  total: number;
  /** 0-100, rounded down so 100 means every chapter. */
  pct: number;
}

/** Chapters ticked out of the course's chapters. Ticks for chapters the course no longer has don't count. */
export function courseProgress(pack: CoursePack, track: CertTrack): CourseProgress {
  const ticked = track.chaptersDone ?? {};
  const total = pack.subtopics.length;
  const done = pack.subtopics.filter((s) => ticked[s.id] !== undefined).length;
  return { done, total, pct: total ? Math.floor((done / total) * 100) : 0 };
}

/** The first unticked chapter in course order, or undefined when the course is finished. */
export function nextChapter(pack: CoursePack, track: CertTrack): CoursePack["subtopics"][number] | undefined {
  const ticked = track.chaptersDone ?? {};
  return pack.subtopics.find((s) => ticked[s.id] === undefined);
}

/** The ticked chapter to offer to untick: the latest day, then the latest in course order. */
export function lastTicked(pack: CoursePack, track: CertTrack): CoursePack["subtopics"][number] | undefined {
  const ticked = track.chaptersDone ?? {};
  let last: CoursePack["subtopics"][number] | undefined;
  for (const s of pack.subtopics) {
    if (ticked[s.id] !== undefined && (!last || ticked[s.id] >= ticked[last.id])) last = s;
  }
  return last;
}

export const courseFinished = (pack: CoursePack, track: CertTrack) => pack.subtopics.length > 0 && !nextChapter(pack, track);

/**
 * "Done up to": every chapter before and including `upTo` ticked on `day`. Earlier ticks keep their day.
 * No `upTo` (or an unknown one) ticks nothing. It makes no log entries and pays no XP.
 */
export function ticksUpTo(pack: CoursePack, chaptersDone: Record<string, Day> = {}, upTo: string | undefined, day: Day): Record<string, Day> {
  const out = { ...chaptersDone };
  const end = upTo === undefined ? -1 : pack.subtopics.findIndex((s) => s.id === upTo);
  for (let i = 0; i <= end; i++) out[pack.subtopics[i].id] ??= day;
  return out;
}

/** Course pack ids with a finished track: each earns one course trophy, however many tracks finish it. */
export function finishedCourses(data: AppData): Set<string> {
  const out = new Set<string>();
  for (const t of data.tracks) {
    const p = findPack(t.packId, data.customPacks);
    if (p && isCoursePack(p) && courseFinished(p, t)) out.add(p.id);
  }
  return out;
}

/** The courses of a path in path order. */
export function pathCourses(pathId: string, catalog: Pack[]): CoursePack[] {
  return catalog
    .filter((p): p is CoursePack => isCoursePack(p) && p.path?.id === pathId)
    .sort((a, b) => a.path!.order - b.path!.order);
}

/** Every path the catalog's courses belong to, each with its courses in order. */
export function coursePaths(catalog: Pack[]): { id: string; name: string; courses: CoursePack[] }[] {
  const ids = [...new Set(catalog.filter(isCoursePack).flatMap((p) => (p.path ? [p.path.id] : [])))];
  return ids.map((id) => {
    const courses = pathCourses(id, catalog);
    return { id, name: courses[0].path!.name, courses };
  });
}

/** The first course in the path that isn't finished yet: where "Start a path" begins by default. */
export function firstUnfinishedInPath(data: AppData, pathId: string): CoursePack | undefined {
  const done = finishedCourses(data);
  return pathCourses(pathId, listPacks(data.customPacks)).find((p) => !done.has(p.id));
}

/**
 * The course to offer after this one: the next unfinished course after it in its path.
 * Undefined when the course is in no path or the rest of the path is finished.
 */
export function nextInPath(data: AppData, packId: string): CoursePack | undefined {
  const pack = findPack(packId, data.customPacks);
  if (!pack || !isCoursePack(pack) || !pack.path) return undefined;
  const done = finishedCourses(data);
  const order = pack.path.order;
  return pathCourses(pack.path.id, listPacks(data.customPacks)).find((p) => p.path!.order > order && !done.has(p.id));
}

/**
 * For a list of every track: `nextInPath`, but only on a finished course, the one closest before the offered one,
 * so a path joined partway shows each offer once and not on every earlier course.
 */
export function pathOfferOn(data: AppData, packId: string): CoursePack | undefined {
  const offer = nextInPath(data, packId);
  const done = finishedCourses(data);
  if (!offer || !done.has(packId)) return undefined;
  const from = findPack(packId, data.customPacks) as CoursePack;
  const closer = pathCourses(offer.path!.id, listPacks(data.customPacks))
    .some((p) => p.path!.order > from.path!.order && p.path!.order < offer.path!.order && done.has(p.id));
  return closer ? undefined : offer;
}
