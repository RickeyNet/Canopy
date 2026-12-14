import { describe, expect, it } from "vitest";
import {
  chapterLessonProgress, courseFinished, courseProgress, currentLesson, hasLessons, lessonDone, lessonStep,
} from "../../src/core/courses";
import { defaultData, migrate, reducer } from "../../src/core/data";
import {
  initialPlan, planLessons, setCurrentChapter, setPlanLessonStep, skipProgress, startActions, tickPlanLesson, type OnboardingPlan,
} from "../../src/core/onboarding";
import { checkPack, listPacks, loadPack, validatePack } from "../../src/core/packs";
import type { AppData, CertTrack, CoursePack } from "../../src/core/types";
import { LESSON_XP, MAX_LESSONS_XP_PER_DAY, lessonXp, totalXp } from "../../src/core/xp";

const T = "2026-12-12";
const T2 = "2026-12-13";

/** A custom course with lessons: c1 has three, c2 two, c3 none (ticked as a whole). */
const course: CoursePack = {
  kind: "course", id: "lessons-course", name: "Lessons course", platform: "Custom", skills: ["html"], officialUrl: "", retrieved: T,
  domains: [{ id: "1", name: "Part", weight: 100 }],
  subtopics: [
    { id: "c1", domainId: "1", text: "One", lessons: [
      { id: "l1", title: "Lesson 1", kind: "workshop", steps: 40 },
      { id: "l2", title: "Lesson 2", kind: "lab", steps: 1 },
      { id: "l3", title: "Lesson 3", kind: "quiz", steps: 1 },
    ] },
    { id: "c2", domainId: "1", text: "Two", lessons: [
      { id: "l4", title: "Lesson 4", kind: "lecture", steps: 5 },
      { id: "l5", title: "Lesson 5", kind: "review", steps: 1 },
    ] },
    { id: "c3", domainId: "1", text: "Three" },
  ],
};
const started = (): AppData => reducer({ ...defaultData(), customPacks: [structuredClone(course)] }, { t: "startCourse", packId: course.id, on: T });
const trackOf = (d: AppData): CertTrack => d.tracks.find((t) => t.packId === course.id)!;
const tick = (d: AppData, lessonId: string, done = true, on = T, live = true) =>
  reducer(d, { t: "tickLesson", trackId: course.id, lessonId, done, on, live });

describe("course lessons", () => {
  it("the fcc and Mimo packs list lessons; other courses don't", () => {
    for (const p of listPacks()) {
      if (p.kind !== "course") continue;
      expect(hasLessons(p), p.id).toBe(p.platform === "freeCodeCamp" || p.platform === "Mimo");
    }
  });

  it("a pack's lessons need unique ids, a title, a kind and whole steps; import keeps them", () => {
    expect(validatePack(course)).toEqual([]);
    const bad = structuredClone(course);
    bad.subtopics[1].lessons![0] = { id: "l1", title: "", kind: "lab", steps: 0 };
    expect(validatePack(bad)).toEqual(expect.arrayContaining(["duplicate lesson id l1", "chapter c2 has a lesson without an id, title, kind or steps"]));
    expect(checkPack(JSON.parse(JSON.stringify(course)), []).pack).toEqual(course);
  });

  it("ticking a lesson counts it; the last open one ticks its chapter", () => {
    let d = tick(started(), "l1");
    expect(lessonDone(trackOf(d), "c1", "l1")).toBe(true);
    expect(chapterLessonProgress(course.subtopics[0], trackOf(d))).toEqual({ done: 1, total: 3 });
    expect(trackOf(d).chaptersDone).toEqual({});
    d = tick(tick(d, "l2"), "l3", true, T2);
    expect(trackOf(d).chaptersDone).toEqual({ c1: T2 });
    expect(courseProgress(course, trackOf(d)).done).toBe(1);
    // Ticking a done lesson again or an unknown one changes nothing.
    expect(tick(d, "l1")).toBe(d);
    expect(tick(d, "nope")).toBe(d);
  });

  it("a whole course ticked lesson by lesson (and c3 as a chapter) is finished", () => {
    let d = started();
    for (const id of ["l1", "l2", "l3", "l4", "l5"]) d = tick(d, id);
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c3", done: true, on: T });
    expect(courseFinished(course, trackOf(d))).toBe(true);
  });

  it("a ticked chapter shows its lessons done; unticking one lesson unticks the chapter and keeps the others", () => {
    let d = reducer(started(), { t: "tickChapter", trackId: course.id, chapterId: "c1", done: true, on: T });
    expect(chapterLessonProgress(course.subtopics[0], trackOf(d))).toEqual({ done: 3, total: 3 });
    d = tick(d, "l2", false, T2);
    expect(trackOf(d).chaptersDone).toEqual({});
    expect(trackOf(d).lessonsDone).toEqual({ l1: { on: T }, l3: { on: T } });
  });

  it("unticking a chapter unticks its lessons", () => {
    let d = tick(tick(started(), "l1"), "l4");
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c1", done: true, on: T });
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c1", done: false, on: T });
    expect(trackOf(d).lessonsDone).toEqual({ l4: { on: T, live: true } });
    expect(lessonDone(trackOf(d), "c1", "l1")).toBe(false);
  });

  it("the lesson in progress is the first not done; its step is saved, clamped, and dropped once it is done", () => {
    let d = tick(started(), "l1");
    expect(currentLesson(course, trackOf(d))?.lesson.id).toBe("l2");
    d = reducer(d, { t: "setLessonStep", trackId: course.id, lessonId: "l4", step: 3 });
    expect(trackOf(d).lessonAt).toEqual({ id: "l4", step: 3 });
    expect(lessonStep(trackOf(d), "l4")).toBe(3);
    expect(lessonStep(trackOf(d), "l2")).toBe(0);
    d = reducer(d, { t: "setLessonStep", trackId: course.id, lessonId: "l4", step: 99 });
    expect(trackOf(d).lessonAt).toEqual({ id: "l4", step: 5 });
    // A done lesson or an unknown one can't hold a step.
    expect(reducer(d, { t: "setLessonStep", trackId: course.id, lessonId: "l1", step: 2 })).toBe(d);
    expect(reducer(d, { t: "setLessonStep", trackId: course.id, lessonId: "nope", step: 2 })).toBe(d);
    d = tick(d, "l4");
    expect(trackOf(d).lessonAt).toBeUndefined();
    d = reducer(d, { t: "setLessonStep", trackId: course.id, lessonId: "l5", step: 1 });
    d = reducer(d, { t: "setLessonStep", trackId: course.id, lessonId: "l5", step: 0 });
    expect(trackOf(d).lessonAt).toBeUndefined();
  });
});

describe("lesson XP", () => {
  it("pays LESSON_XP per lesson ticked live, once, and nothing for ticks without live", () => {
    let d = tick(started(), "l1");
    expect(lessonXp(d)).toBe(LESSON_XP);
    expect(totalXp(d)).toBe(LESSON_XP);
    d = tick(d, "l2", true, T, false);
    expect(lessonXp(d)).toBe(LESSON_XP);
    // Unticking takes it back; ticking again pays it once more, not twice.
    d = tick(d, "l1", false);
    expect(lessonXp(d)).toBe(0);
    d = tick(d, "l1");
    expect(lessonXp(d)).toBe(LESSON_XP);
  });

  it("a ticked chapter pays nothing for its lessons", () => {
    const d = reducer(started(), { t: "tickChapter", trackId: course.id, chapterId: "c1", done: true, on: T });
    expect(lessonXp(d)).toBe(0);
  });

  it("pays at most MAX_LESSONS_XP_PER_DAY lessons a day", () => {
    const many: CoursePack = {
      ...course, id: "many",
      subtopics: [{ id: "c1", domainId: "1", text: "One", lessons: Array.from({ length: 15 }, (_, i) => ({ id: `m${i}`, title: `M${i}`, kind: "lab", steps: 1 })) }],
    };
    let d = reducer({ ...defaultData(), customPacks: [many] }, { t: "startCourse", packId: many.id, on: T });
    for (let i = 0; i < 15; i++) d = reducer(d, { t: "tickLesson", trackId: many.id, lessonId: `m${i}`, done: true, on: i < 12 ? T : T2, live: true });
    expect(lessonXp(d)).toBe((MAX_LESSONS_XP_PER_DAY + 3) * LESSON_XP);
  });
});

describe("saved lessons", () => {
  it("an old data.json without lessons loads unchanged", () => {
    const old = { ...started(), tracks: started().tracks.map((t) => ({ ...t, chaptersDone: { c3: T } })) };
    expect(migrate(JSON.parse(JSON.stringify(old)))).toEqual(old);
  });

  it("lesson ticks and the step survive a reload; bad ones are dropped, not the track", () => {
    let d = tick(started(), "l1");
    d = reducer(d, { t: "setLessonStep", trackId: course.id, lessonId: "l2", step: 1 });
    expect(migrate(JSON.parse(JSON.stringify(d)))).toEqual(d);
    const file = JSON.parse(JSON.stringify(d));
    file.tracks[0].lessonsDone = { l1: { on: T, live: "yes" }, l2: { on: "soon" }, l3: "2026-12-01" };
    file.tracks[0].lessonAt = { id: "l2", step: 1.5 };
    const m = migrate(file);
    expect(trackOf(m).lessonsDone).toEqual({ l1: { on: T } });
    expect(trackOf(m).lessonAt).toBeUndefined();
  });
});

describe("onboarding lessons", () => {
  const packs = [...listPacks(), course];
  const plan = (over: Partial<OnboardingPlan> = {}): OnboardingPlan =>
    setCurrentChapter({ ...initialPlan([], packs), pursuing: ["Custom"], taking: { [course.id]: "" }, ...over }, course.id, "c2");
  const start = (p: OnboardingPlan) => {
    const data = { ...defaultData(), customPacks: [structuredClone(course)] };
    return startActions(packs, p, T, data).reduce(reducer, data);
  };

  it("lists the lessons of the chapter the user is on, with the first open one in progress", () => {
    expect(planLessons(course, setCurrentChapter(plan(), course.id, ""))).toBeUndefined();
    const p = tickPlanLesson(plan(), course.id, "l4", true);
    const l = planLessons(course, setPlanLessonStep(p, course.id, "l5", 1))!;
    expect(l.chapter.id).toBe("c2");
    expect([...l.ticked]).toEqual(["l4"]);
    expect(l.current?.id).toBe("l5");
    expect(l.step).toBe(1);
    // A chapter without lessons lists none.
    expect(planLessons(course, setCurrentChapter(p, course.id, "c3"))).toBeUndefined();
  });

  it("Start ticks the earlier chapters, the ticked lessons and the step, with no XP", () => {
    let p = tickPlanLesson(plan(), course.id, "l4", true);
    p = setPlanLessonStep(p, course.id, "l5", 1);
    const d = start(p);
    const t = trackOf(d);
    expect(t.chaptersDone).toEqual({ c1: T });
    expect(t.lessonsDone).toEqual({ l4: { on: T } });
    expect(t.lessonAt).toEqual({ id: "l5", step: 1 });
    expect(totalXp(d)).toBe(0);
  });

  it("a step said for a lesson later ticked is not saved; Skip drops the lessons", () => {
    let p = setPlanLessonStep(plan(), course.id, "l4", 3);
    p = tickPlanLesson(p, course.id, "l4", true);
    expect(trackOf(start(p)).lessonAt).toBeUndefined();
    const skipped = skipProgress(p, course.id);
    expect(planLessons(course, setCurrentChapter(skipped, course.id, "c2"))?.ticked.size).toBe(0);
  });

  it("an fcc course in progress offers its chapter's lessons", () => {
    const fcc = loadPack("fcc-responsive-web-design-v9") as CoursePack;
    const p = setCurrentChapter({ ...initialPlan([], packs), pursuing: ["freeCodeCamp"], taking: { [fcc.id]: "" } }, fcc.id, "1.1");
    expect(planLessons(fcc, p)?.lessons).toHaveLength(23);
  });
});

describe("optional projects", () => {
  // c1 gets a fourth, optional lesson.
  const extra: CoursePack = structuredClone(course);
  extra.subtopics[0].lessons!.push({ id: "o1", title: "Extra", kind: "optional-project", steps: 1 });
  const chapter = extra.subtopics[0];
  const optional = chapter.lessons![3];
  const start = () => reducer({ ...defaultData(), customPacks: [structuredClone(extra)] }, { t: "startCourse", packId: extra.id, on: T });
  const all = (d: AppData) => ["l1", "l2", "l3"].reduce((x, id) => tick(x, id), d);
  const whole = (d: AppData, done: boolean) => reducer(d, { t: "tickChapter", trackId: extra.id, chapterId: "c1", done, on: T });

  it("a chapter is done without them, and they stay open until ticked", () => {
    const d = all(start());
    expect(trackOf(d).chaptersDone).toEqual({ c1: T });
    expect(lessonDone(trackOf(d), "c1", optional)).toBe(false);
    expect(chapterLessonProgress(chapter, trackOf(d))).toEqual({ done: 3, total: 3 });
    expect(currentLesson(extra, trackOf(d))?.lesson.id).toBe("l4");
    expect(lessonDone(trackOf(whole(start(), true)), "c1", optional)).toBe(false);
  });

  it("ticking or unticking one leaves its chapter alone", () => {
    let d = tick(all(start()), "o1");
    expect(lessonDone(trackOf(d), "c1", optional)).toBe(true);
    d = tick(d, "o1", false);
    expect(trackOf(d).chaptersDone).toEqual({ c1: T });
    expect(lessonDone(trackOf(d), "c1", optional)).toBe(false);
    d = tick(start(), "o1");
    expect(trackOf(d).chaptersDone).toEqual({});
  });

  it("unticking a lesson or the chapter keeps their own ticks", () => {
    const d = tick(whole(start(), true), "o1");
    for (const after of [tick(d, "l1", false), whole(d, false)]) {
      expect(trackOf(after).chaptersDone).toEqual({});
      expect(lessonDone(trackOf(after), "c1", optional)).toBe(true);
    }
    // Unticking a required lesson must not tick the optional one along with the others.
    expect(trackOf(tick(whole(start(), true), "l1", false)).lessonsDone).toEqual({ l2: { on: T }, l3: { on: T } });
  });

  it("onboarding doesn't call one the lesson in progress", () => {
    let plan: OnboardingPlan = setCurrentChapter(initialPlan([], [extra]), extra.id, "c1");
    for (const id of ["l1", "l2", "l3"]) plan = tickPlanLesson(plan, extra.id, id, true);
    expect(planLessons(extra, plan)?.current).toBeUndefined();
  });
});
