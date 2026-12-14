/** Course tracks: chapter progress, "next chapter", "Done up to", finished courses and course paths. */
import { findPack, listPacks } from "./packs";
import { isCoursePack, type AppData, type CertTrack, type CoursePack, type CoursePath, type Day, type Lesson, type Pack } from "./types";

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

/** The course's place in the path (1-based), or undefined when it isn't in that path. */
export function pathOrder(pack: CoursePack, pathId: string): number | undefined {
  return pack.paths?.find((p) => p.id === pathId)?.order;
}

/** The courses of a path in path order. */
export function pathCourses(pathId: string, catalog: Pack[]): CoursePack[] {
  return catalog
    .filter((p): p is CoursePack => isCoursePack(p) && pathOrder(p, pathId) !== undefined)
    .sort((a, b) => pathOrder(a, pathId)! - pathOrder(b, pathId)!);
}

/** Every path the catalog's courses belong to, in the order first met, each with its courses in order. */
export function coursePaths(catalog: Pack[]): { id: string; name: string; courses: CoursePack[] }[] {
  const names = new Map<string, string>();
  for (const p of catalog) if (isCoursePack(p)) for (const at of p.paths ?? []) if (!names.has(at.id)) names.set(at.id, at.name);
  return [...names].map(([id, name]) => ({ id, name, courses: pathCourses(id, catalog) }));
}

/** The first course in the path that isn't finished yet: where "Start a path" begins by default. */
export function firstUnfinishedInPath(data: AppData, pathId: string): CoursePack | undefined {
  const done = finishedCourses(data);
  return pathCourses(pathId, listPacks(data.customPacks)).find((p) => !done.has(p.id));
}

/**
 * Of the paths a course is in, the one the user follows: the path holding most of the courses they have a track for.
 * A tie goes to the path the course lists first. Undefined when the course is in no path.
 */
export function followedPath(data: AppData, pack: CoursePack): CoursePath | undefined {
  const tracked = new Set(data.tracks.map((t) => t.packId));
  const catalog = listPacks(data.customPacks);
  let best: CoursePath | undefined;
  let most = -1;
  for (const at of pack.paths ?? []) {
    const n = pathCourses(at.id, catalog).filter((p) => tracked.has(p.id)).length;
    if (n > most) [best, most] = [at, n];
  }
  return best;
}

/**
 * The course to offer after this one: the next unfinished course after it in the path the user follows.
 * Undefined when the course is in no path or the rest of the path is finished.
 */
export function nextInPath(data: AppData, packId: string): CoursePack | undefined {
  const pack = findPack(packId, data.customPacks);
  const path = pack && isCoursePack(pack) ? followedPath(data, pack) : undefined;
  if (!path) return undefined;
  const done = finishedCourses(data);
  return pathCourses(path.id, listPacks(data.customPacks)).find((p) => pathOrder(p, path.id)! > path.order && !done.has(p.id));
}

/**
 * For a list of every track: `nextInPath`, but only on a finished course, the one closest before the offered one,
 * so a path joined partway shows each offer once and not on every earlier course.
 */
export function pathOfferOn(data: AppData, packId: string): CoursePack | undefined {
  const offer = nextInPath(data, packId);
  const done = finishedCourses(data);
  if (!offer || !done.has(packId)) return undefined;
  const path = followedPath(data, findPack(packId, data.customPacks) as CoursePack)!;
  const until = pathOrder(offer, path.id)!;
  const closer = pathCourses(path.id, listPacks(data.customPacks)).some((p) => {
    const at = pathOrder(p, path.id)!;
    return at > path.order && at < until && done.has(p.id);
  });
  return closer ? undefined : offer;
}

type Chapter = CoursePack["subtopics"][number];

/** A chapter's lessons; [] when the course lists none (then the chapter is ticked as a whole). */
export const chapterLessons = (chapter: Chapter | undefined): Lesson[] => chapter?.lessons ?? [];

/** True when the course lists lessons for any chapter. */
export const hasLessons = (pack: CoursePack) => pack.subtopics.some((s) => chapterLessons(s).length > 0);

/** The chapter holding a lesson. */
export const lessonChapter = (pack: CoursePack, lessonId: string): Chapter | undefined =>
  pack.subtopics.find((s) => chapterLessons(s).some((l) => l.id === lessonId));

/** An extra the platform offers beside a chapter's lessons (a Mimo optional project): the chapter is done without it. */
export const isOptionalLesson = (lesson: Lesson) => lesson.kind === "optional-project";

/** The lessons a chapter needs to count as done. */
export const requiredLessons = (chapter: Chapter | undefined): Lesson[] => chapterLessons(chapter).filter((l) => !isOptionalLesson(l));

/**
 * A lesson is done when ticked, or when its whole chapter is (ticked as a whole, or before lessons were listed).
 * An optional lesson is done only when ticked itself, so pass the lesson rather than its id where it may be one.
 */
export function lessonDone(track: CertTrack, chapterId: string, lesson: Lesson | string): boolean {
  const id = typeof lesson === "string" ? lesson : lesson.id;
  if (track.lessonsDone?.[id] !== undefined) return true;
  return (typeof lesson === "string" || !isOptionalLesson(lesson)) && track.chaptersDone?.[chapterId] !== undefined;
}

/** Required lessons done out of the chapter's required lessons. */
export function chapterLessonProgress(chapter: Chapter, track: CertTrack): { done: number; total: number } {
  const lessons = requiredLessons(chapter);
  return { done: lessons.filter((l) => lessonDone(track, chapter.id, l)).length, total: lessons.length };
}

/** The lesson in progress: the first required one not done, in course order. Undefined when all are done or none are listed. */
export function currentLesson(pack: CoursePack, track: CertTrack): { chapter: Chapter; lesson: Lesson } | undefined {
  for (const chapter of pack.subtopics) {
    const lesson = requiredLessons(chapter).find((l) => !lessonDone(track, chapter.id, l));
    if (lesson) return { chapter, lesson };
  }
  return undefined;
}

/** The step reached in a lesson (0 when none is saved for it): only the lesson in progress keeps one. */
export function lessonStep(track: CertTrack, lessonId: string): number {
  return track.lessonAt?.id === lessonId ? track.lessonAt.step : 0;
}

/** A step for a lesson: a whole number from 1 to its steps, or 0 (none). */
export const clampStep = (lesson: Lesson, step: number) =>
  Number.isFinite(step) ? Math.max(0, Math.min(lesson.steps, Math.floor(step))) : 0;

/** Drops the saved step when its lesson is done or no longer in the course. */
function tidyLessonAt(pack: CoursePack, track: CertTrack): CertTrack {
  const at = track.lessonAt;
  if (!at) return track;
  const chapter = lessonChapter(pack, at.id);
  const lesson = chapterLessons(chapter).find((l) => l.id === at.id);
  if (chapter && lesson && !lessonDone(track, chapter.id, lesson)) return track;
  const { lessonAt: _gone, ...rest } = track;
  return rest;
}

/**
 * Tick or untick one lesson. Ticking the last open required lesson of a chapter ticks the chapter (on `on`); unticking a
 * required lesson of a ticked chapter unticks the chapter and keeps its other lessons ticked (on the chapter's day, not
 * live). Optional lessons never tick or untick their chapter.
 * `live`: ticked while studying, so it pays XP (`lessonXp`); onboarding's ticks are not. Unknown lessons change nothing.
 */
export function tickLesson(pack: CoursePack, track: CertTrack, lessonId: string, done: boolean, on: Day, live: boolean): CertTrack {
  const chapter = lessonChapter(pack, lessonId);
  const lesson = chapterLessons(chapter).find((l) => l.id === lessonId);
  if (!chapter || !lesson || lessonDone(track, chapter.id, lesson) === done) return track;
  const lessons = requiredLessons(chapter);
  const optional = isOptionalLesson(lesson);
  let lessonsDone = { ...(track.lessonsDone ?? {}) };
  let chaptersDone = { ...(track.chaptersDone ?? {}) };
  if (done) {
    lessonsDone[lessonId] = live ? { on, live: true } : { on };
    if (!optional && lessons.every((l) => lessonsDone[l.id] !== undefined)) chaptersDone[chapter.id] ??= on;
  } else {
    const chapterDay = chaptersDone[chapter.id];
    if (!optional && chapterDay !== undefined) {
      for (const l of lessons) lessonsDone[l.id] ??= { on: chapterDay };
      const { [chapter.id]: _c, ...rest } = chaptersDone;
      chaptersDone = rest;
    }
    const { [lessonId]: _l, ...rest } = lessonsDone;
    lessonsDone = rest;
  }
  return tidyLessonAt(pack, { ...track, chaptersDone, lessonsDone });
}

/**
 * Tick or untick a whole chapter. Unticking one with lessons unticks its required lessons too (else they would all still
 * be done, and so the chapter); optional ones keep their own ticks. Ticking pays no XP.
 */
export function tickChapter(pack: CoursePack, track: CertTrack, chapterId: string, done: boolean, on: Day): CertTrack {
  const chapter = pack.subtopics.find((s) => s.id === chapterId);
  const { [chapterId]: was, ...rest } = track.chaptersDone ?? {};
  if (!chapter || done === (was !== undefined)) return track;
  if (done) return tidyLessonAt(pack, { ...track, chaptersDone: { ...rest, [chapterId]: on } });
  const ids = new Set(requiredLessons(chapter).map((l) => l.id));
  if (!ids.size) return { ...track, chaptersDone: rest };
  const lessonsDone = Object.fromEntries(Object.entries(track.lessonsDone ?? {}).filter(([id]) => !ids.has(id)));
  return { ...track, chaptersDone: rest, lessonsDone };
}

/** Save the step reached in a lesson not done yet; 0 (or a done or unknown lesson) clears it. */
export function setLessonStep(pack: CoursePack, track: CertTrack, lessonId: string, step: number): CertTrack {
  const chapter = lessonChapter(pack, lessonId);
  const lesson = chapterLessons(chapter).find((l) => l.id === lessonId);
  if (!lesson) return track;
  const n = lessonDone(track, chapter!.id, lesson) ? 0 : clampStep(lesson, step);
  const { lessonAt: _old, ...rest } = track;
  if (n === 0) return track.lessonAt?.id === lessonId ? rest : track;
  return { ...rest, lessonAt: { id: lessonId, step: n } };
}
