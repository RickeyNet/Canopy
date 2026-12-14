import { describe, expect, it } from "vitest";
import { courseFinished, coursePaths } from "../../src/core/courses";
import { defaultData, reducer } from "../../src/core/data";
import {
  canStart, completeEarlier, courseGroups, courseOptions, courseState, currentChapter, earlierToComplete, followPath, initialPlan,
  onboardingSteps, planChoices, plannedTicks, progressPacks, setCourseState, setCurrentChapter, skipProgress, startActions,
  type OnboardingPlan,
} from "../../src/core/onboarding";
import { listPacks } from "../../src/core/packs";

const T = "2026-12-13";
const packs = listPacks();
const path = coursePaths(packs).find((p) => p.id === "bootdev-backend-python-golang")!;
const [first, second, third] = path.courses;
const plan = (over: Partial<OnboardingPlan> = {}): OnboardingPlan => ({ ...initialPlan([], packs), pursuing: ["boot.dev"], ...over });
const ticks = (p: OnboardingPlan) => plannedTicks(third, p).size;
const run = (p: OnboardingPlan) => startActions(packs, p, T).reduce(reducer, defaultData());

describe("onboarding courses: states", () => {
  it("starts not started, and a course holds one state at a time", () => {
    expect(courseState(plan(), first.id)).toBe("not-started");
    const done = setCourseState(plan(), first.id, "completed");
    expect(courseState(done, first.id)).toBe("completed");
    const on = setCourseState(done, first.id, "in-progress");
    expect(courseState(on, first.id)).toBe("in-progress");
    expect(on.completed).toEqual([]);
    expect(setCourseState(on, first.id, "not-started").taking).toEqual({});
  });

  it("only asks about courses in progress; completed ones are listed apart", () => {
    const p = setCourseState(setCourseState(plan(), first.id, "completed"), second.id, "in-progress");
    expect(progressPacks(packs, p).map((c) => c.id)).toEqual([second.id]);
    expect(planChoices(packs, p).completed).toEqual([first.id]);
    expect(planChoices(packs, p).courses).toEqual([{ packId: second.id }]);
  });

  it("can't start on completed courses alone, and shows no progress step for them", () => {
    const p = setCourseState(plan(), first.id, "completed");
    expect(canStart(packs, p)).toBe(false);
    expect(onboardingSteps(packs, p)).toEqual(["pursue", "courses", "review"]);
  });

  it("starts a completed course like a path's earlier course: all ticked, not active", () => {
    const p = setCourseState(setCourseState(plan(), first.id, "completed"), second.id, "in-progress");
    const d = run(p);
    expect(courseFinished(first, d.tracks.find((t) => t.packId === first.id)!)).toBe(true);
    expect(d.profile.activeTrackIds).toEqual([second.id]);
    expect(d.entries).toEqual([]);
    const viaPath = reducer(defaultData(), { t: "startPath", pathId: path.id, packId: second.id, on: T });
    expect(d.tracks).toEqual(viaPath.tracks);
  });
});

describe("onboarding courses: the chapter you're on", () => {
  const taking = setCourseState(plan(), third.id, "in-progress");

  it("leaves that chapter open and counts the earlier ones done", () => {
    const p = setCurrentChapter(taking, third.id, third.subtopics[2].id);
    expect(currentChapter(third, p)).toBe(third.subtopics[2].id);
    expect([...plannedTicks(third, p)]).toEqual([third.subtopics[0].id, third.subtopics[1].id]);
    expect(planChoices(packs, p).courses).toEqual([{ packId: third.id, doneUpTo: third.subtopics[1].id }]);
    const d = run(p);
    expect(Object.keys(d.tracks[0].chaptersDone!)).toHaveLength(2);
    expect(d.entries).toEqual([]);
  });

  it("ticks nothing on the first chapter, or with none picked", () => {
    expect(ticks(setCurrentChapter(taking, third.id, third.subtopics[0].id))).toBe(0);
    expect(ticks(taking)).toBe(0);
    expect(ticks(setCurrentChapter(setCurrentChapter(taking, third.id, third.subtopics[1].id), third.id, ""))).toBe(0);
  });

  it("opens a chapter ticked by hand before; skipping forgets it", () => {
    const byHand = { ...taking, ticked: { [third.id]: [third.subtopics[2].id] } };
    expect(ticks(setCurrentChapter(byHand, third.id, third.subtopics[2].id))).toBe(2);
    const skipped = skipProgress(setCurrentChapter(taking, third.id, third.subtopics[2].id), third.id);
    expect(ticks(skipped)).toBe(0);
    expect(courseState(skipped, third.id)).toBe("in-progress");
  });

  it("loads a plan of the old shape: 'Done up to' means on the chapter after it", () => {
    const old = plan({ taking: { [third.id]: third.subtopics[1].id } });
    expect(courseState(old, third.id)).toBe("in-progress");
    expect(currentChapter(third, old)).toBe(third.subtopics[2].id);
    expect(ticks(old)).toBe(2);
    expect(run(old).profile.activeTrackIds).toEqual([third.id]);
    const whole = plan({ taking: { [third.id]: third.subtopics[third.subtopics.length - 1].id } });
    expect(currentChapter(third, whole)).toBe("");
    expect(ticks(whole)).toBe(third.subtopics.length);
  });
});

describe("onboarding courses: platforms and paths", () => {
  const offered = courseOptions(packs, plan());

  it("groups by platform with counts, and splits the followed path from single courses", () => {
    const p = setCourseState(setCourseState(plan(), first.id, "completed"), second.id, "in-progress");
    const [none] = courseGroups(offered, p);
    expect(none).toMatchObject({ platform: "boot.dev", completed: 1, inProgress: 1, path: undefined });
    expect(none.singles).toHaveLength(none.courses.length);
    expect(none.paths.map((x) => x.id)).toContain(path.id);
    const [followed] = courseGroups(offered, followPath(p, "boot.dev", path.id));
    expect(followed.path!.courses.map((c) => c.id)).toEqual(path.courses.map((c) => c.id));
    expect(followed.singles).toHaveLength(followed.courses.length - path.courses.length);
    expect(courseGroups(offered, followPath(followPath(p, "boot.dev", path.id), "boot.dev", ""))[0].path).toBeUndefined();
  });

  it("offers a path's earlier courses only once a course is marked, and marks them only when asked", () => {
    expect(earlierToComplete(plan(), path.courses, third.id)).toEqual([]);
    const p = setCourseState(plan(), third.id, "in-progress");
    expect(earlierToComplete(p, path.courses, third.id).map((c) => c.id)).toEqual([first.id, second.id]);
    expect(courseState(p, first.id)).toBe("not-started");
    const all = completeEarlier(p, path.courses, third.id);
    expect([first, second, third].map((c) => courseState(all, c.id))).toEqual(["completed", "completed", "in-progress"]);
    expect(earlierToComplete(all, path.courses, third.id)).toEqual([]);
    expect(earlierToComplete(setCourseState(plan(), third.id, "completed"), path.courses, third.id)).toHaveLength(2);
  });
});
