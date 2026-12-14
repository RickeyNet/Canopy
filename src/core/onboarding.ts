/**
 * First-run onboarding: which steps show and what "Start studying" dispatches. Nothing is picked by default:
 * the bundled packs are a library to choose from.
 */
import { chapterLessons, isOptionalLesson, clampStep, coursePaths, ticksUpTo } from "./courses";
import { defaultData, newId, reducer, type Action } from "./data";
import { isDone } from "./degree";
import { degreeLevel, isBundledDegree, listDegrees } from "./packs/degrees";
import {
  COURSE_PLATFORMS, VENDORS, isCertPack, isCoursePack,
  type AppData, type CertPack, type Confidence, type CoursePack, type CoursePlatform, type Day, type DegreeCourseState,
  type DegreePack, type EarnedCert, type Pack, type Source, type Vendor,
} from "./types";

export type OnboardingStep = "pursue" | "degree" | "compare" | "held" | "studying" | "courses" | "progress" | "review";

/** Where the user already is on a cert. Everything starts unanswered. */
export interface CertProgress {
  /** Domain id -> one rating for all its topics. */
  domains: Record<string, Confidence>;
  /** Topic id -> its own rating, over its domain's. */
  topics: Record<string, Confidence>;
  /** Latest practice-exam score as typed, on the pack's scoreScale ("" is none). */
  score: string;
  source: string;
  scoreDate: Day | "";
}
export const NO_PROGRESS: CertProgress = { domains: {}, topics: {}, score: "", source: "", scoreDate: "" };

/** What the user has picked so far. */
export interface OnboardingPlan {
  /** Chosen vendors and course platforms. */
  pursuing: string[];
  /** Certs already held -> earned day ("" is no date). */
  earned: Record<string, Day | "">;
  /** Certs being studied now, in the order picked. */
  studying: string[];
  /** Exam day per studied cert ("" or missing is none). */
  examDates: Record<string, Day | "">;
  /** Courses in progress -> "Done up to" (last finished) chapter id ("" is none). */
  taking: Record<string, string>;
  /** Courses already completed. Never also in `taking`. Missing in plans from before it was asked. */
  completed?: string[];
  /** Course pack id -> the chapter the user is on: it stays open and every earlier one counts done. Over `taking`. */
  chapterOn?: Record<string, string>;
  /** Course platform -> the path the user says they follow. */
  paths?: Partial<Record<CoursePlatform, string>>;
  /** Cert pack id -> what was entered on the progress step. */
  progress: Record<string, CertProgress>;
  /** Course pack id -> chapter ids ticked one by one, beside "Done up to". */
  ticked: Record<string, string[]>;
  /** Course pack id -> lessons ticked in the chapter the user is on (courses that list lessons). */
  lessonsTicked?: Record<string, string[]>;
  /** Course pack id -> the step reached in the lesson in progress. */
  lessonAt?: Record<string, { id: string; step: number }>;
  /** The degree program picked (its school is in `pursuing`) and the courses already passed, transferred or in progress. */
  degree?: { packId: string; courses: Record<string, DegreeCourseState> };
  /** Certs a passed degree course is aligned with that the user chose to mark earned -> day ("" is none). */
  degreeCerts?: Record<string, Day | "">;
}

/** The vendors and platforms that have at least one pack, in VENDORS / COURSE_PLATFORMS order. */
export function pursuitOptions(packs: Pack[]): { vendors: Vendor[]; platforms: CoursePlatform[] } {
  return {
    vendors: VENDORS.filter((v) => packs.some((p) => isCertPack(p) && p.vendor === v)),
    platforms: COURSE_PLATFORMS.filter((pl) => packs.some((p) => isCoursePack(p) && p.platform === pl)),
  };
}

/** A plan with the earned certs filled in and their vendors chosen (setup after "I passed"); empty on a fresh file. */
export function initialPlan(earned: EarnedCert[], packs: Pack[]): OnboardingPlan {
  const certs = packs.filter(isCertPack);
  const held = earned.filter((e) => certs.some((p) => p.id === e.packId));
  const vendors = new Set(held.map((e) => certs.find((p) => p.id === e.packId)!.vendor));
  return {
    pursuing: VENDORS.filter((v) => vendors.has(v)),
    earned: Object.fromEntries(held.map((e) => [e.packId, e.on ?? ""])),
    studying: [],
    examDates: {},
    taking: {},
    progress: {},
    ticked: {},
  };
}

/** The pursuit for a school with no bundled program: the degree step then offers a custom degree. */
export const OTHER_SCHOOL = "Another school";

/**
 * Degree programs of the chosen schools (`pursuing` holds school names too). "Another school" offers the custom degrees
 * of schools with no bundled program.
 */
export function degreeOptions(plan: OnboardingPlan, degrees: DegreePack[] = listDegrees()): DegreePack[] {
  const bundledSchools = new Set(degrees.filter((d) => isBundledDegree(d.id)).map((d) => d.school));
  return degrees.filter((d) => plan.pursuing.includes(d.school) || (plan.pursuing.includes(OTHER_SCHOOL) && !bundledSchools.has(d.school)));
}

/** The picked degree program, while its school is still chosen. */
export function chosenDegree(plan: OnboardingPlan, degrees: DegreePack[] = listDegrees()): DegreePack | undefined {
  return plan.degree && degreeOptions(plan, degrees).find((d) => d.id === plan.degree!.packId);
}

/**
 * The other programs of the picked one's school at the same level (a bachelor's is compared with bachelor's programs):
 * the compare step shows what carries over to each.
 */
export function compareOptions(plan: OnboardingPlan, degrees: DegreePack[] = listDegrees()): DegreePack[] {
  const picked = chosenDegree(plan, degrees);
  const level = picked && degreeLevel(picked);
  return picked ? degrees.filter((d) => d.school === picked.school && d.id !== picked.id && degreeLevel(d) === level) : [];
}

/** Cert packs of the chosen vendors. */
export function heldOptions(packs: Pack[], plan: OnboardingPlan): CertPack[] {
  return packs.filter(isCertPack).filter((p) => plan.pursuing.includes(p.vendor));
}

/** Certs of the chosen vendors that the plan doesn't already hold. */
export function studyOptions(packs: Pack[], plan: OnboardingPlan): CertPack[] {
  return heldOptions(packs, plan).filter((p) => !(p.id in plan.earned));
}

/** Course packs of the chosen platforms. */
export function courseOptions(packs: Pack[], plan: OnboardingPlan): CoursePack[] {
  return packs.filter(isCoursePack).filter((p) => plan.pursuing.includes(p.platform));
}

export type CourseState = "not-started" | "completed" | "in-progress";

export function courseState(plan: OnboardingPlan, packId: string): CourseState {
  if (plan.completed?.includes(packId)) return "completed";
  return packId in plan.taking ? "in-progress" : "not-started";
}

/** Set one course's state. The chapters entered for it are kept, in case it goes back to in progress. */
export function setCourseState(plan: OnboardingPlan, packId: string, state: CourseState): OnboardingPlan {
  const { [packId]: upTo, ...taking } = plan.taking;
  const completed = (plan.completed ?? []).filter((id) => id !== packId);
  if (state === "completed") completed.push(packId);
  return { ...plan, completed, taking: state === "in-progress" ? { ...taking, [packId]: upTo ?? "" } : taking };
}

/**
 * The courses step, one group per platform with a course: how many are completed and in progress, the platform's paths,
 * the followed path's courses in path order, and every other course (all of them when no path is followed).
 */
export function courseGroups(courses: CoursePack[], plan: OnboardingPlan) {
  return COURSE_PLATFORMS.map((platform) => {
    const all = courses.filter((c) => c.platform === platform);
    const paths = coursePaths(all);
    const path = paths.find((p) => p.id === plan.paths?.[platform]);
    return {
      platform,
      courses: all,
      completed: all.filter((c) => courseState(plan, c.id) === "completed").length,
      inProgress: all.filter((c) => courseState(plan, c.id) === "in-progress").length,
      paths,
      path,
      singles: path ? all.filter((c) => !path.courses.includes(c)) : all,
    };
  }).filter((g) => g.courses.length);
}

/** Follow a path on a platform ("" is none). Course states stay as they are. */
export function followPath(plan: OnboardingPlan, platform: CoursePlatform, pathId: string): OnboardingPlan {
  const { [platform]: _old, ...rest } = plan.paths ?? {};
  return { ...plan, paths: pathId ? { ...rest, [platform]: pathId } : rest };
}

/**
 * The courses before this one in the path (`ordered`) not marked completed yet: what "mark earlier completed" would
 * mark. None unless this course is itself in progress or completed.
 */
export function earlierToComplete(plan: OnboardingPlan, ordered: CoursePack[], packId: string): CoursePack[] {
  if (courseState(plan, packId) === "not-started") return [];
  const at = ordered.findIndex((c) => c.id === packId);
  return ordered.slice(0, Math.max(at, 0)).filter((c) => courseState(plan, c.id) !== "completed");
}

export function completeEarlier(plan: OnboardingPlan, ordered: CoursePack[], packId: string): OnboardingPlan {
  return earlierToComplete(plan, ordered, packId).reduce((p, c) => setCourseState(p, c.id, "completed"), plan);
}

/** The last finished chapter of a course in progress: the one before the chapter the user is on, else `taking`. */
export function doneUpTo(pack: CoursePack, plan: OnboardingPlan): string | undefined {
  const at = pack.subtopics.findIndex((s) => s.id === plan.chapterOn?.[pack.id]);
  return (at < 0 ? plan.taking[pack.id] : pack.subtopics[at - 1]?.id) || undefined;
}

/** The chapter the user is on ("" when not said). A plan holding only "Done up to" is on the chapter after it. */
export function currentChapter(pack: CoursePack, plan: OnboardingPlan): string {
  const said = plan.chapterOn?.[pack.id];
  if (said && pack.subtopics.some((s) => s.id === said)) return said;
  const upTo = pack.subtopics.findIndex((s) => s.id === plan.taking[pack.id]);
  return upTo < 0 ? "" : pack.subtopics[upTo + 1]?.id ?? "";
}

/** Say which chapter the user is on ("" clears it). It is left open, even if it was ticked by hand before. */
export function setCurrentChapter(plan: OnboardingPlan, packId: string, chapterId: string): OnboardingPlan {
  const { [packId]: _old, ...chapterOn } = plan.chapterOn ?? {};
  return {
    ...plan,
    taking: { ...plan.taking, [packId]: "" },
    chapterOn: chapterId ? { ...chapterOn, [packId]: chapterId } : chapterOn,
    ticked: { ...plan.ticked, [packId]: (plan.ticked[packId] ?? []).filter((id) => id !== chapterId) },
  };
}

/**
 * The chapter the user is on and its lessons, for a course that lists them: which are ticked, the lesson in progress
 * (the first required one not ticked) and the step reached in it (0 when not said). Undefined without a chapter or lessons.
 */
export function planLessons(pack: CoursePack, plan: OnboardingPlan) {
  const chapter = pack.subtopics.find((s) => s.id === currentChapter(pack, plan));
  const lessons = chapterLessons(chapter);
  if (!chapter || !lessons.length) return undefined;
  const said = new Set(plan.lessonsTicked?.[pack.id] ?? []);
  const ticked = new Set(lessons.filter((l) => said.has(l.id)).map((l) => l.id));
  const current = lessons.find((l) => !ticked.has(l.id) && !isOptionalLesson(l));
  const at = plan.lessonAt?.[pack.id];
  const step = current && at?.id === current.id ? clampStep(current, at.step) : 0;
  return { chapter, lessons, ticked, current, step };
}

/** Tick or untick a lesson of the chapter the user is on. */
export function tickPlanLesson(plan: OnboardingPlan, packId: string, lessonId: string, on: boolean): OnboardingPlan {
  const list = (plan.lessonsTicked?.[packId] ?? []).filter((id) => id !== lessonId);
  return { ...plan, lessonsTicked: { ...plan.lessonsTicked, [packId]: on ? [...list, lessonId] : list } };
}

/** The step reached in the lesson in progress; 0 clears it. */
export function setPlanLessonStep(plan: OnboardingPlan, packId: string, lessonId: string, step: number): OnboardingPlan {
  const { [packId]: _old, ...rest } = plan.lessonAt ?? {};
  const n = Number.isFinite(step) ? Math.max(0, Math.floor(step)) : 0;
  return { ...plan, lessonAt: n ? { ...rest, [packId]: { id: lessonId, step: n } } : rest };
}

/** The steps to show: a step with nothing to choose from is skipped. */
export function onboardingSteps(packs: Pack[], plan: OnboardingPlan, degrees: DegreePack[] = listDegrees()): OnboardingStep[] {
  const steps: OnboardingStep[] = ["pursue"];
  if (degreeOptions(plan, degrees).length || plan.pursuing.includes(OTHER_SCHOOL)) steps.push("degree");
  // Comparing needs something done to carry over.
  const done = Object.values(plan.degree?.courses ?? {}).some((c) => isDone(c.status));
  if (done && compareOptions(plan, degrees).length) steps.push("compare");
  if (heldOptions(packs, plan).length) steps.push("held");
  if (studyOptions(packs, plan).length) steps.push("studying");
  if (courseOptions(packs, plan).length) steps.push("courses");
  if (progressPacks(packs, plan).length) steps.push("progress");
  steps.push("review");
  return steps;
}

/** What the plan comes to, limited to what the chosen vendors and platforms still show. */
export function planChoices(packs: Pack[], plan: OnboardingPlan) {
  const held = heldOptions(packs, plan);
  const earned: EarnedCert[] = held
    .filter((p) => p.id in plan.earned)
    .map((p) => ({ packId: p.id, ...(plan.earned[p.id] ? { on: plan.earned[p.id] } : {}) }));
  // Certs marked earned beside a passed degree course (the degree step), whatever vendors were chosen.
  for (const [packId, on] of Object.entries(plan.degreeCerts ?? {})) {
    if (earned.some((e) => e.packId === packId) || !packs.some((p) => p.id === packId && isCertPack(p))) continue;
    earned.push({ packId, ...(on ? { on } : {}) });
  }
  const open = new Set(studyOptions(packs, plan).map((p) => p.id));
  const studying = plan.studying
    .filter((id, i) => open.has(id) && plan.studying.indexOf(id) === i)
    .map((id) => ({ packId: id, ...(plan.examDates[id] ? { examDate: plan.examDates[id] } : {}) }));
  const offered = courseOptions(packs, plan);
  const courses = offered
    .filter((c) => courseState(plan, c.id) === "in-progress")
    .map((c) => {
      const upTo = doneUpTo(c, plan);
      return { packId: c.id, ...(upTo ? { doneUpTo: upTo } : {}) };
    });
  const completed = offered.filter((c) => courseState(plan, c.id) === "completed").map((c) => c.id);
  return { earned, studying, courses, completed };
}

/** Start needs a cert to study, a course in progress or a degree program; completed courses alone aren't enough. */
export function canStart(packs: Pack[], plan: OnboardingPlan, degrees: DegreePack[] = listDegrees()): boolean {
  const { studying, courses } = planChoices(packs, plan);
  return studying.length + courses.length > 0 || !!chosenDegree(plan, degrees);
}

/** The picked certs, then courses in progress, that the progress step walks through one at a time. */
export function progressPacks(packs: Pack[], plan: OnboardingPlan): Pack[] {
  const { studying, courses } = planChoices(packs, plan);
  return [...studying, ...courses].map((c) => packs.find((p) => p.id === c.packId)!);
}

/** A topic's entered rating: its own, else its domain's, else none. */
export function topicRating(progress: CertProgress, topic: { id: string; domainId: string }): Confidence | undefined {
  return progress.topics[topic.id] ?? progress.domains[topic.domainId];
}

/** The rating every topic of the domain shares, else undefined (unrated or mixed). */
export function domainRating(pack: CertPack, progress: CertProgress, domainId: string): Confidence | undefined {
  const values = new Set(pack.subtopics.filter((s) => s.domainId === domainId).map((s) => topicRating(progress, s)));
  return values.size === 1 ? [...values][0] : undefined;
}

/** One rating for every topic of a domain: it replaces ratings given topic by topic. */
export function rateDomain(pack: CertPack, progress: CertProgress, domainId: string, value: Confidence): CertProgress {
  const topics = { ...progress.topics };
  for (const s of pack.subtopics) if (s.domainId === domainId) delete topics[s.id];
  return { ...progress, domains: { ...progress.domains, [domainId]: value }, topics };
}

/** "Skip for this one": drop everything entered about one cert or course, so its track starts at zero. */
export function skipProgress(plan: OnboardingPlan, packId: string): OnboardingPlan {
  const { [packId]: _p, ...progress } = plan.progress;
  const { [packId]: _t, ...ticked } = plan.ticked;
  const { [packId]: _e, ...examDates } = plan.examDates;
  const taking = packId in plan.taking ? { ...plan.taking, [packId]: "" } : plan.taking;
  const { [packId]: _c, ...chapterOn } = plan.chapterOn ?? {};
  const { [packId]: _l, ...lessonsTicked } = plan.lessonsTicked ?? {};
  const { [packId]: _a, ...lessonAt } = plan.lessonAt ?? {};
  return { ...plan, progress, ticked, examDates, taking, chapterOn, lessonsTicked, lessonAt };
}

/** Why the practice-exam fields can't be saved, or null when they are all empty or all good. */
export function scoreProblem(pack: CertPack, progress: CertProgress, today: Day): string | null {
  const score = progress.score.trim();
  const source = progress.source.trim();
  if (!score && !source && !progress.scoreDate) return null;
  const n = Number(score);
  if (!score || !(n >= 0 && n <= pack.scoreScale)) return `Enter a score from 0 to ${pack.scoreScale}, or clear the practice-exam fields.`;
  if (!source) return "Name where the practice exam came from.";
  if (!progress.scoreDate || progress.scoreDate > today) return "Enter the day you took it, today or earlier.";
  return null;
}

/**
 * The chapters the plan ticks on a course: all of a completed one; else those before the chapter the user is on plus the
 * ones ticked one by one.
 */
export function plannedTicks(pack: CoursePack, plan: OnboardingPlan): Set<string> {
  if (courseState(plan, pack.id) === "completed") return new Set(pack.subtopics.map((s) => s.id));
  const upTo = ticksUpTo(pack, {}, doneUpTo(pack, plan), "-");
  return new Set(pack.subtopics.filter((s) => upTo[s.id] !== undefined || plan.ticked[pack.id]?.includes(s.id)).map((s) => s.id));
}

/**
 * The entered ratings and latest practice exam of one cert's track. Ratings are `baseline` (what was already known,
 * not progress made this week). The exam is a backfill entry of 0 minutes: coverage and score history, no XP,
 * streak, quest or daily cap.
 */
function certProgressActions(data: AppData, pack: CertPack, trackId: string, progress: CertProgress, today: Day, now: string): Action[] {
  const out: Action[] = [];
  for (const s of pack.subtopics) {
    const value = topicRating(progress, s);
    if (value !== undefined) out.push({ t: "setConfidence", ev: { at: now, trackId, subtopicId: s.id, value, baseline: true } });
  }
  if (!progress.score.trim() || scoreProblem(pack, progress, today)) return out;
  const name = progress.source.trim();
  const same = (a: string) => a.toLowerCase() === name.toLowerCase();
  let source: Source | undefined = data.sources.find((s) => s.trackId === trackId && s.kind === "practice-exam" && same(s.name));
  if (!source) {
    const suggested = pack.suggestedSources?.find((s) => s.kind === "practice-exam" && same(s.name));
    source = { id: newId(), trackId, kind: "practice-exam", name: suggested?.name ?? name, ...(suggested ? { url: suggested.url } : {}) };
    out.push({ t: "upsertSource", s: source });
  }
  out.push({
    t: "addEntries",
    es: [{
      id: newId(), at: `${progress.scoreDate}T12:00:00`, trackId, type: "practice-exam", minutes: 0,
      subtopicIds: pack.subtopics.map((s) => s.id), score: Number(progress.score), sourceId: source.id, backfill: true,
    }],
  });
  return out;
}

/**
 * What "Start studying" dispatches, in order: every cert's earned state, the first studied cert as the viewed goal
 * (`setActiveGoal`), the other certs beside it (`startCert`), then the courses, then the progress entered for each.
 * `data` is what they apply to (it decides the track ids). Empty when nothing can start.
 */
export function startActions(
  packs: Pack[], plan: OnboardingPlan, today: Day, data: AppData = defaultData(), now: string = new Date().toISOString(),
  degrees: DegreePack[] = listDegrees(data.customDegrees),
): Action[] {
  if (!canStart(packs, plan, degrees)) return [];
  const { earned, studying, courses, completed } = planChoices(packs, plan);
  const out: Action[] = [];
  for (const p of packs.filter(isCertPack)) {
    const e = earned.find((x) => x.packId === p.id);
    out.push({ t: "setEarned", packId: p.id, earned: !!e, ...(e?.on ? { on: e.on } : {}) });
  }
  studying.forEach((s, i) => out.push(i === 0 ? { t: "setActiveGoal", ...s } : { t: "startCert", ...s }));
  for (const packId of completed) out.push({ t: "finishCourse", packId, on: today });
  for (const c of courses) out.push({ t: "startCourse", ...c, on: today });
  const degree = chosenDegree(plan, degrees);
  if (degree) out.push({ t: "startDegree", packId: degree.id, courses: plan.degree!.courses });

  const started = out.reduce(reducer, data);
  for (const pack of progressPacks(packs, plan)) {
    const track = started.tracks.find((t) => t.packId === pack.id);
    if (!track) continue;
    if (isCoursePack(pack)) {
      for (const chapterId of plan.ticked[pack.id] ?? []) out.push({ t: "tickChapter", trackId: track.id, chapterId, done: true, on: today });
      // Lessons entered here were done before: ticked without `live`, so they pay no XP.
      const lessons = planLessons(pack, plan);
      for (const lessonId of lessons?.ticked ?? []) out.push({ t: "tickLesson", trackId: track.id, lessonId, done: true, on: today });
      if (lessons?.current && lessons.step) out.push({ t: "setLessonStep", trackId: track.id, lessonId: lessons.current.id, step: lessons.step });
    } else if (plan.progress[pack.id]) {
      out.push(...certProgressActions(started, pack, track.id, plan.progress[pack.id], today, now));
    }
  }
  return out;
}
