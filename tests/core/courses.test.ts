import { describe, expect, it } from "vitest";
import coursePackJson from "../fixtures/course-pack.json";
import { buildCoachContext, coachSystemFor, COACH_SYSTEM, COURSE_COACH_SYSTEM, practiceTestPrompt } from "../../src/core/aiContext";
import {
  courseProgress, coursePaths, finishedCourses, firstUnfinishedInPath, followedPath, nextChapter, nextInPath, pathCourses, pathOfferOn, ticksUpTo,
} from "../../src/core/courses";
import { activeTrack, activeTracks, defaultData, migrate, reducer } from "../../src/core/data";
import { checkPack, listPacks, readPackFile, validatePack } from "../../src/core/packs";
import { dayQuests, questDoneOn, questProgress, questSlots } from "../../src/core/quests";
import type { AppData, CertTrack, CoursePack, Pack } from "../../src/core/types";
import { COURSE_TROPHY_XP, EARNED_CERT_XP, MAX_QUESTS_XP_PER_DAY, paidQuests, totalXp } from "../../src/core/xp";
import { entry, mkData, pack as scor, track as scorTrack } from "./fixtures";

const T = "2026-12-12";
const course = coursePackJson as CoursePack;
const withCourse = (over: Partial<AppData> = {}): AppData => mkData({ customPacks: [structuredClone(course)], ...over });
const courseTrack = (chaptersDone: Record<string, string> = {}): CertTrack => ({ id: course.id, packId: course.id, targetConfidence: 4, chaptersDone });

/** Five one-part courses in one path, as custom packs. */
const pathCourse = (order: number): CoursePack => ({
  kind: "course", id: `p${order}`, name: `Path course ${order}`, platform: "Custom", skills: ["go"], officialUrl: "", retrieved: T,
  paths: [{ id: "test-path", name: "Test path", order }],
  domains: [{ id: "1", name: `Path course ${order}`, weight: 100 }],
  subtopics: [1, 2, 3].map((n) => ({ id: `p${order}-c${n}`, domainId: "1", text: `Chapter ${n}` })),
});
// Stored out of order: the path's order comes from `paths[].order`, not the list.
const PATH = [3, 1, 5, 2, 4].map(pathCourse);
const pathData = (): AppData => ({ ...defaultData(), customPacks: structuredClone(PATH) });

describe("schema v4 migration", () => {
  /** A data.json as written by v3: one `activeTrackId`, no `activeTrackIds`, `viewTrackId` or chapter ticks. */
  const V3_FILE = {
    schemaVersion: 3,
    profile: { earned: [{ packId: "secplus-sy0-801", on: "2025-05-01" }], activeTrackId: "scor" },
    tracks: [
      { id: "scor", packId: "scor-350-701", targetConfidence: 4, examDate: "2027-01-20" },
      { id: "ccna-200-301", packId: "ccna-200-301", targetConfidence: 4 },
    ],
    entries: [{ id: "e1", at: "2026-12-10T10:00:00.000Z", trackId: "scor", type: "lab", minutes: 60, subtopicIds: ["2.8"] }],
    confidence: [{ at: "2026-12-10T11:00:00.000Z", trackId: "scor", subtopicId: "2.8", value: 3 }],
    sources: [{ id: "boson-exsim-scor", trackId: "scor", kind: "practice-exam", name: "Boson ExSim SCOR" }],
    quests: [{ id: "2026-12-10-scor-domain-lab", day: "2026-12-10", trackId: "scor", kind: "domain-lab", domainId: "2", target: 20, label: "Lab" }],
    projects: [{ id: "p1", name: "Firewall refresh", archived: false }],
    tasks: [{ id: "t1", projectId: "p1", title: "Draft change plan", status: "doing" }],
    focusSessions: [],
    breaks: [{ at: "2026-12-11T10:26:00.000Z", exercise: "water", reps: 1, result: "done" }],
    focusRun: { state: { phase: "idle", done: 2 }, prompt: [] },
    settings: { ...defaultData().settings, theme: "amber" },
    customPacks: [],
    procedures: [],
  };

  it("makes the old active track the only active one and the one viewed, keeping everything else", () => {
    const m = migrate(structuredClone(V3_FILE));
    expect(m.schemaVersion).toBe(4);
    expect(m.profile).toEqual({ earned: V3_FILE.profile.earned, activeTrackIds: ["scor"], viewTrackId: "scor" });
    expect("activeTrackId" in m.profile).toBe(false);
    for (const k of ["tracks", "entries", "confidence", "sources", "quests", "projects", "tasks", "breaks", "focusRun", "settings"] as const) {
      expect(m[k]).toEqual(V3_FILE[k]);
    }
    expect(activeTrack(m)?.id).toBe("scor");
    // The saved v4 file reads back the same.
    expect(migrate(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });

  it("a v3 file with no goal, or a goal whose track is gone, has no active track", () => {
    for (const profile of [{ earned: [] }, { earned: [], activeTrackId: "gone" }]) {
      expect(migrate({ ...structuredClone(V3_FILE), profile }).profile).toEqual({ earned: [], activeTrackIds: [] });
    }
  });

  it("repairs a v4 profile: unknown and repeated ids dropped, a viewed track that isn't active falls back", () => {
    const m = migrate({ ...structuredClone(V3_FILE), schemaVersion: 4, profile: { earned: [], activeTrackIds: ["ccna-200-301", "gone", "scor", "ccna-200-301", 7], viewTrackId: "gone" } });
    expect(m.profile).toEqual({ earned: [], activeTrackIds: ["ccna-200-301", "scor"], viewTrackId: "ccna-200-301" });
    const kept = migrate({ ...structuredClone(V3_FILE), schemaVersion: 4, profile: { earned: [], activeTrackIds: ["ccna-200-301", "scor"], viewTrackId: "scor" } });
    expect(kept.profile.viewTrackId).toBe("scor");
  });

  it("keeps a course track and its custom course, dropping only bad chapter ticks; a course is never 'earned'", () => {
    const m = migrate({
      ...structuredClone(V3_FILE), schemaVersion: 4, customPacks: [course],
      profile: { earned: [{ packId: course.id }], activeTrackIds: ["scor", course.id], viewTrackId: course.id },
      tracks: [...V3_FILE.tracks, { id: course.id, packId: course.id, targetConfidence: 4, chaptersDone: { c1: "2026-12-01", c2: "soon", c3: 5 } }],
    });
    expect(m.customPacks).toEqual([course]);
    expect(m.tracks[2]).toEqual({ id: course.id, packId: course.id, targetConfidence: 4, chaptersDone: { c1: "2026-12-01" } });
    expect(m.profile).toEqual({ earned: [], activeTrackIds: ["scor", course.id], viewTrackId: course.id });
    expect(migrate(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
});

describe("pack validation for both kinds", () => {
  const bad = (over: Record<string, unknown>) => validatePack({ ...structuredClone(course), ...over } as Pack).join("; ");

  it("the test course and every bundled pack are valid", () => {
    expect(validatePack(course)).toEqual([]);
    for (const p of listPacks()) expect(validatePack(p), p.id).toEqual([]);
  });

  it("a cert still needs its cert fields", () => {
    const p = { ...structuredClone(scor), vendor: "Acme", level: "expert" } as unknown as Pack;
    expect(validatePack(p).join()).toMatch(/vendor.*level/);
  });

  it("a course needs a known platform, skills, a whole path order and equal parts summing to 100", () => {
    expect(bad({ platform: "Udemy" })).toMatch(/unknown platform Udemy/);
    expect(bad({ skills: [] })).toMatch(/at least one skill/);
    expect(bad({ skills: ["Python"] })).toMatch(/lower case/);
    expect(bad({ skills: ["go", "go"] })).toMatch(/listed twice/);
    expect(bad({ paths: [{ id: "x", name: "X", order: 0 }] })).toMatch(/order 0/);
    expect(bad({ paths: [{ id: "", name: "X", order: 1 }] })).toMatch(/path needs an id/);
    expect(bad({ paths: [] })).toMatch(/at least one path/);
    expect(bad({ paths: [{ id: "x", name: "X", order: 1 }, { id: "x", name: "X", order: 2 }] })).toMatch(/path is listed twice/);
    expect(bad({ paths: [{ id: "x", name: "X", order: 1 }, { id: "y", name: "Y", order: 7 }] })).toBe("");
    // The single "path" is only an import form: a stored pack lists "paths".
    expect(bad({ path: { id: "x", name: "X", order: 1 } })).toMatch(/lists its paths in "paths"/);
    expect(bad({ domains: [{ id: "1", name: "A", weight: 60 }, { id: "2", name: "B", weight: 40 }] })).toMatch(/equal weights/);
    expect(bad({ domains: [{ id: "1", name: "A", weight: 50 }, { id: "2", name: "B", weight: 40 }] })).toMatch(/sum to 90/);
    expect(bad({ examCode: "X-1", scoreScale: 100 })).toMatch(/no examCode.*no scoreScale/);
    expect(bad({ retrieved: "today" })).toMatch(/retrieved/);
    expect(bad({ subtopics: [...course.subtopics, { id: "c1", domainId: "1", text: "again" }] })).toMatch(/duplicate subtopic id c1/);
  });

  it("three equal parts may round to 33.34 + 33.33 + 33.33", () => {
    const domains = [{ id: "1", name: "A", weight: 33.34 }, { id: "2", name: "B", weight: 33.33 }, { id: "3", name: "C", weight: 33.33 }];
    const subtopics = domains.map((d) => ({ id: `c${d.id}`, domainId: d.id, text: d.name }));
    expect(validatePack({ ...course, domains, subtopics })).toEqual([]);
  });

  it("a public platform's course needs an https URL; Mimo and Custom courses may have none", () => {
    expect(bad({ platform: "boot.dev", officialUrl: "" })).toMatch(/https URL$/);
    expect(bad({ platform: "freeCodeCamp", officialUrl: "http://x" })).toMatch(/https URL/);
    expect(bad({ platform: "Mimo", officialUrl: "" })).toBe("");
    expect(bad({ platform: "boot.dev", officialUrl: "https://example.com/course" })).toBe("");
  });

  it("imports a course file as a clean copy, and refuses a junk kind", () => {
    const r = readPackFile(JSON.stringify({ ...course, extra: 1, vendor: "Cisco" }), []);
    expect(r.pack).toEqual(course);
    expect(checkPack({ ...course, kind: "book" }, []).errors).toEqual(['"kind" must be "cert" or "course"']);
    const e = checkPack({ ...course, platform: "Nope", skills: "python", domains: [] }, []).errors!.join("; ");
    expect(e).toMatch(/"skills" must be a list/);
    expect(e).toMatch(/"domains" must be a list with at least one part/);
    expect(e).toMatch(/unknown platform Nope/);
    expect(checkPack(course, [course]).errors!.join()).toMatch(/already imported/);
  });

  it("imports an older course file with one \"path\" as a list of one, and refuses both forms at once", () => {
    const place = { id: "x", name: "X", order: 2 };
    expect(checkPack({ ...course, path: place }, []).pack).toEqual({ ...course, paths: [place] });
    const both = { ...course, path: place, paths: [place] };
    expect(checkPack(both, []).errors!.join()).toMatch(/either "paths" or the older "path"/);
    expect(checkPack({ ...course, paths: place }, []).errors!.join()).toMatch(/"paths" must be a list/);
    expect(checkPack({ ...course, paths: [] }, []).pack).toEqual(course);
    // Saved data from before keeps its custom path course.
    const old = { ...defaultData(), customPacks: [{ ...course, path: place }] };
    expect(migrate(JSON.parse(JSON.stringify(old))).customPacks).toEqual([{ ...course, paths: [place] }]);
  });

  it("an imported course is saved, survives a reload and works as a track", () => {
    let d = reducer(defaultData(), { t: "addPack", pack: course });
    d = reducer(d, { t: "startCourse", packId: course.id, on: T });
    expect(migrate(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});

describe("course progress and next chapter", () => {
  it("counts ticked chapters and finds the first unticked one in order", () => {
    expect(courseProgress(course, courseTrack())).toEqual({ done: 0, total: 5, pct: 0 });
    expect(nextChapter(course, courseTrack())?.id).toBe("c1");
    const t = courseTrack({ c1: T, c2: T, c4: T, gone: T });
    expect(courseProgress(course, t)).toEqual({ done: 3, total: 5, pct: 60 });
    expect(nextChapter(course, t)?.id).toBe("c3");
    const all = courseTrack(Object.fromEntries(course.subtopics.map((s) => [s.id, T])));
    expect(courseProgress(course, all)).toEqual({ done: 5, total: 5, pct: 100 });
    expect(nextChapter(course, all)).toBeUndefined();
  });

  it("tickChapter ticks, unticks and re-ticks; only known chapters of course tracks", () => {
    let d = reducer(withCourse(), { t: "startCourse", packId: course.id, on: T });
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c1", done: true, on: "2026-12-10" });
    expect(d.tracks.find((t) => t.id === course.id)!.chaptersDone).toEqual({ c1: "2026-12-10" });
    // Ticking again keeps the first day.
    expect(reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c1", done: true, on: T })).toBe(d);
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c1", done: false, on: T });
    expect(d.tracks.find((t) => t.id === course.id)!.chaptersDone).toEqual({});
    expect(reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "nope", done: true, on: T })).toBe(d);
    expect(reducer(d, { t: "tickChapter", trackId: "scor", chapterId: "1.1", done: true, on: T })).toBe(d);
  });
});

describe("Done up to", () => {
  it("ticks every chapter before and including it on that day, with no log entries and no XP", () => {
    const d = reducer(withCourse(), { t: "startCourse", packId: course.id, doneUpTo: "c3", on: T });
    const t = d.tracks.find((x) => x.packId === course.id)!;
    expect(t.chaptersDone).toEqual({ c1: T, c2: T, c3: T });
    expect(d.entries).toEqual([]);
    expect(totalXp(d)).toBe(0);
    expect(nextChapter(course, t)?.id).toBe("c4");
    // It joins the active tracks at the end; the viewed track stays.
    expect(d.profile.activeTrackIds).toEqual(["scor", course.id]);
    expect(activeTrack(d)?.id).toBe("scor");
  });

  it("keeps earlier ticks' days, and none or an unknown chapter ticks nothing", () => {
    expect(ticksUpTo(course, { c1: "2026-11-01" }, "c2", T)).toEqual({ c1: "2026-11-01", c2: T });
    expect(ticksUpTo(course, {}, undefined, T)).toEqual({});
    expect(ticksUpTo(course, {}, "nope", T)).toEqual({});
  });

  it("starting a course again picks up its track and adds the new ticks", () => {
    let d = reducer(withCourse(), { t: "startCourse", packId: course.id, doneUpTo: "c1", on: "2026-12-01" });
    d = reducer(d, { t: "startCourse", packId: course.id, doneUpTo: "c2", on: T });
    expect(d.tracks.filter((t) => t.packId === course.id)).toEqual([{ ...courseTrack({ c1: "2026-12-01", c2: T }), id: course.id }]);
    expect(d.profile.activeTrackIds).toEqual(["scor", course.id]);
  });

  it("startCourse ignores cert and unknown packs", () => {
    const d = withCourse();
    expect(reducer(d, { t: "startCourse", packId: "scor-350-701", on: T })).toBe(d);
    expect(reducer(d, { t: "startCourse", packId: "nope", on: T })).toBe(d);
  });
});

describe("course paths", () => {
  it("lists a path's courses in path order", () => {
    expect(pathCourses("test-path", PATH).map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4", "p5"]);
  });

  it("started on its third course: the first two are finished, earning their trophies once", () => {
    let d = reducer(pathData(), { t: "startPath", pathId: "test-path", packId: "p3", doneUpTo: "p3-c1", on: T });
    const byPack = (id: string) => d.tracks.find((t) => t.packId === id)!;
    expect(d.tracks.map((t) => t.packId)).toEqual(["p1", "p2", "p3"]);
    expect(courseProgress(PATH[1], byPack("p1")).pct).toBe(100);
    expect(courseProgress(PATH[3], byPack("p2")).pct).toBe(100);
    expect(byPack("p3").chaptersDone).toEqual({ "p3-c1": T });
    expect(d.profile.activeTrackIds).toEqual(["p3"]);
    expect(d.profile.viewTrackId).toBe("p3");
    expect(d.entries).toEqual([]);
    expect([...finishedCourses(d)].sort()).toEqual(["p1", "p2"]);
    expect(totalXp(d)).toBe(2 * COURSE_TROPHY_XP);
    // Starting the same path again never pays twice.
    d = reducer(d, { t: "startPath", pathId: "test-path", packId: "p3", on: T });
    expect(totalXp(d)).toBe(2 * COURSE_TROPHY_XP);
    expect(d.tracks).toHaveLength(3);
  });

  it("without a course, starts the first unfinished one", () => {
    let d = pathData();
    expect(firstUnfinishedInPath(d, "test-path")?.id).toBe("p1");
    d = reducer(d, { t: "startPath", pathId: "test-path", packId: "p2", on: T });
    d = reducer(d, { t: "setActiveTracks", ids: [] });
    d = reducer(d, { t: "startPath", pathId: "test-path", on: T });
    expect(d.profile.activeTrackIds).toEqual(["p2"]);
    expect(reducer(d, { t: "startPath", pathId: "no-such-path", on: T })).toBe(d);
  });

  it("finishing a course offers the next unfinished one in its path", () => {
    let d = reducer(pathData(), { t: "startPath", pathId: "test-path", packId: "p3", on: T });
    expect(nextInPath(d, "p3")?.id).toBe("p4");
    // p4 already done another way: the offer skips it.
    d = reducer(d, { t: "startCourse", packId: "p4", doneUpTo: "p4-c3", on: T });
    expect(nextInPath(d, "p3")?.id).toBe("p5");
    expect(nextInPath(d, "p5")).toBeUndefined();
    expect(nextInPath(d, course.id)).toBeUndefined();
    expect(nextInPath(d, "scor-350-701")).toBeUndefined();
  });

  it("lists that offer on one course only: the finished one closest before it", () => {
    const offers = (d: AppData) => [1, 2, 3, 4, 5].map((n) => pathOfferOn(d, `p${n}`)?.id);
    // Joined on p3: p1 and p2 are both finished, and only p2 offers p3.
    let d = reducer(pathData(), { t: "startPath", pathId: "test-path", packId: "p3", on: T });
    expect(offers(d)).toEqual([undefined, "p3", undefined, undefined, undefined]);
    d = reducer(d, { t: "startCourse", packId: "p4", doneUpTo: "p4-c3", on: T });
    expect(offers(d)).toEqual([undefined, "p3", undefined, "p5", undefined]);
  });
});

describe("a course in several paths", () => {
  /** test-path is a, b, c; alt-path is a, x, c, y. a and c sit in both, at their own places. */
  const mk = (id: string, places: [string, number][]): CoursePack => ({
    ...pathCourse(1), id, name: `Course ${id}`,
    paths: places.map(([path, order]) => ({ id: path, name: path === "test-path" ? "Test path" : "Alt path", order })),
    subtopics: [1, 2].map((n) => ({ id: `${id}-c${n}`, domainId: "1", text: `Chapter ${n}` })),
  });
  const SHARED = [
    mk("y", [["alt-path", 4]]), mk("c", [["test-path", 3], ["alt-path", 3]]), mk("x", [["alt-path", 2]]),
    mk("b", [["test-path", 2]]), mk("a", [["test-path", 1], ["alt-path", 1]]),
  ];
  const shared = (): AppData => ({ ...defaultData(), customPacks: structuredClone(SHARED) });
  const ids = (ps: CoursePack[]) => ps.map((p) => p.id);

  it("lists each path with its own courses in its own order", () => {
    expect(ids(pathCourses("test-path", SHARED))).toEqual(["a", "b", "c"]);
    expect(ids(pathCourses("alt-path", SHARED))).toEqual(["a", "x", "c", "y"]);
    expect(coursePaths(SHARED).map((p) => [p.id, p.name, ids(p.courses)])).toEqual([
      ["alt-path", "Alt path", ["a", "x", "c", "y"]],
      ["test-path", "Test path", ["a", "b", "c"]],
    ]);
  });

  it("starting a path partway finishes only the courses before it in that path", () => {
    const alt = reducer(shared(), { t: "startPath", pathId: "alt-path", packId: "c", on: T });
    expect([...finishedCourses(alt)].sort()).toEqual(["a", "x"]);
    expect(alt.profile.activeTrackIds).toEqual(["c"]);
    const main = reducer(shared(), { t: "startPath", pathId: "test-path", packId: "c", on: T });
    expect([...finishedCourses(main)].sort()).toEqual(["a", "b"]);
    expect(firstUnfinishedInPath(main, "alt-path")?.id).toBe("x");
  });

  it("offers the next course in the path the user follows: most tracked courses, a tie to the first listed", () => {
    // Only a tracked: a tie, so a's first path (test-path) offers b.
    let d = reducer(shared(), { t: "startCourse", packId: "a", on: T });
    expect(followedPath(d, SHARED[4])?.id).toBe("test-path");
    expect(nextInPath(d, "a")?.id).toBe("b");
    // x tracked too: alt-path holds more, and offers x.
    d = reducer(d, { t: "startCourse", packId: "x", on: T });
    expect(followedPath(d, SHARED[4])?.id).toBe("alt-path");
    expect(nextInPath(d, "a")?.id).toBe("x");
    // On alt-path, c (last of test-path) still leads on to y.
    d = reducer(shared(), { t: "startPath", pathId: "alt-path", packId: "c", on: T });
    expect(nextInPath(d, "c")?.id).toBe("y");
    expect(followedPath(d, course)).toBeUndefined();
  });

  it("lists an offer on the finished course closest before it in the followed path", () => {
    const d = reducer(shared(), { t: "startPath", pathId: "alt-path", packId: "c", on: T });
    expect(["a", "x", "c"].map((id) => pathOfferOn(d, id)?.id)).toEqual([undefined, "c", undefined]);
  });
});

describe("the course trophy", () => {
  const finishAll = (d: AppData, trackId = course.id) =>
    course.subtopics.reduce((x, s) => reducer(x, { t: "tickChapter", trackId, chapterId: s.id, done: true, on: T }), d);

  it("pays COURSE_TROPHY_XP once when every chapter is ticked, and goes with an untick", () => {
    let d = reducer(withCourse(), { t: "startCourse", packId: course.id, doneUpTo: "c4", on: T });
    expect(totalXp(d)).toBe(0);
    d = finishAll(d);
    expect(totalXp(d)).toBe(COURSE_TROPHY_XP);
    d = finishAll(d);
    expect(totalXp(d)).toBe(COURSE_TROPHY_XP);
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c5", done: false, on: T });
    expect(totalXp(d)).toBe(0);
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c5", done: true, on: T });
    expect(totalXp(d)).toBe(COURSE_TROPHY_XP);
  });

  it("two finished tracks of one course still pay once; a course can't be marked earned", () => {
    let d = finishAll(reducer(withCourse(), { t: "startCourse", packId: course.id, on: T }));
    d = { ...d, tracks: [...d.tracks, { ...d.tracks.find((t) => t.id === course.id)!, id: "copy" }] };
    expect(totalXp(d)).toBe(COURSE_TROPHY_XP);
    expect(reducer(d, { t: "setEarned", packId: course.id, earned: true })).toBe(d);
    expect(EARNED_CERT_XP).toBe(500);
    expect(COURSE_TROPHY_XP).toBe(250);
  });
});

describe("quests across active tracks", () => {
  const ids = ["a", "b", "c", "d", "e"];
  const slots = (n: number, day = T) => Object.fromEntries(questSlots(ids.slice(0, n), day));

  it("3 a day in all: one per track in Today's order, round-robin", () => {
    expect(slots(0)).toEqual({});
    expect(slots(1)).toEqual({ a: 3 });
    expect(slots(2)).toEqual({ a: 2, b: 1 });
    expect(slots(3)).toEqual({ a: 1, b: 1, c: 1 });
  });

  it("with 5 tracks, three get one each and the turn moves on every day so all get quests", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const day = `2026-12-${String(12 + i).padStart(2, "0")}`;
      const s = slots(5, day);
      expect(Object.values(s)).toEqual([1, 1, 1]);
      Object.keys(s).forEach((k) => seen.add(k));
    }
    expect([...seen].sort()).toEqual(ids);
    expect(Object.keys(slots(5, "2026-12-12"))).not.toEqual(Object.keys(slots(5, "2026-12-13")));
  });

  /** Active tracks: SCOR, the test course, CCNA, Security+, AWS CLF (in that order). */
  const five = (): AppData => {
    const certs = ["ccna-200-301", "secplus-sy0-801", "aws-clf-c02"].map((id) => ({ id, packId: id, targetConfidence: 4 }));
    return withCourse({
      tracks: [scorTrack, courseTrack(), ...certs],
      profile: { earned: [], activeTrackIds: ["scor", course.id, ...certs.map((c) => c.id)], viewTrackId: "scor" },
    });
  };
  const questsFor = (d: AppData, n: number) => {
    const x = { ...d, profile: { ...d.profile, activeTrackIds: d.profile.activeTrackIds.slice(0, n) } };
    return reducer(x, { t: "ensureQuests", today: T }).quests;
  };

  it("one active cert track gets its three usual quests, as before", () => {
    const qs = questsFor(five(), 1);
    expect(qs.map((q) => q.kind)).toEqual(["domain-minutes", "domain-lab", "raise-weak"]);
    expect(qs.every((q) => q.trackId === "scor")).toBe(true);
  });

  it("two tracks: 2 and 1; three: one each; five: three of them; quests are added once a day", () => {
    const two = questsFor(five(), 2);
    expect(two.map((q) => [q.trackId, q.kind])).toEqual([["scor", "domain-minutes"], ["scor", "domain-lab"], [course.id, "course-chapter"]]);
    const three = questsFor(five(), 3);
    expect(three.map((q) => [q.trackId, q.kind])).toEqual([["scor", "domain-minutes"], [course.id, "course-chapter"], ["ccna-200-301", "domain-minutes"]]);
    const all = questsFor(five(), 5);
    expect(all).toHaveLength(3);
    expect(new Set(all.map((q) => q.trackId)).size).toBe(3);
    const d = reducer(five(), { t: "ensureQuests", today: T });
    expect(reducer(d, { t: "ensureQuests", today: T })).toBe(d);
  });

  it("switching goals mid-day gives the new track its quests and keeps the old ones", () => {
    let d = reducer(mkData(), { t: "ensureQuests", today: T });
    d = reducer(d, { t: "setActiveGoal", packId: "secplus-sy0-801" });
    expect(d.profile.activeTrackIds).toEqual(["secplus-sy0-801"]);
    d = reducer(d, { t: "ensureQuests", today: T });
    expect(d.quests.map((q) => q.trackId)).toEqual(["scor", "scor", "scor", "secplus-sy0-801", "secplus-sy0-801", "secplus-sy0-801"]);
    expect(dayQuests(d, T)).toEqual([]);
  });

  it("a cert within two weeks of its exam takes the whole day, with targets that grow as the exam nears", () => {
    const withExam = (days: number) => {
      const d = five();
      const examDate = new Date(Date.parse(`${T}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
      return { ...d, tracks: d.tracks.map((t) => (t.id === "scor" ? { ...t, examDate } : t)) };
    };
    const week = questsFor(withExam(7), 5);
    expect(week.map((q) => [q.trackId, q.kind])).toEqual([["scor", "domain-minutes"], ["scor", "domain-lab"], ["scor", "raise-weak"]]);
    expect(week.map((q) => q.target)).toEqual([90, 45, 1]);
    expect(week[0].label).toMatch(/for 90 min$/);
    expect(questsFor(withExam(10), 5).map((q) => q.target)).toEqual([60, 30, 1]);
    expect(questsFor(withExam(0), 5).every((q) => q.trackId === "scor")).toBe(true);
    // Further off, or already past: shared as usual, at the usual targets.
    for (const days of [20, -1]) {
      const qs = questsFor(withExam(days), 5);
      expect(new Set(qs.map((q) => q.trackId)).size).toBe(3);
      expect(qs.filter((q) => q.kind === "domain-minutes").every((q) => q.target === 30)).toBe(true);
    }
  });

  it("setting an exam date mid-day re-plans the day, keeping quests already started", () => {
    const three = (): AppData => {
      const d = five();
      return { ...d, profile: { ...d.profile, activeTrackIds: d.profile.activeTrackIds.slice(0, 3) } };
    };
    let d = reducer(three(), { t: "ensureQuests", today: T });
    const ccna = d.quests.find((q) => q.trackId === "ccna-200-301")!;
    const ccnaPack = listPacks().find((p) => p.id === "ccna-200-301")!;
    const sub = ccnaPack.subtopics.find((s) => s.domainId === ccna.domainId)!.id;
    d = { ...d, entries: [...d.entries, entry(`${T}T09:00`, "read", 10, { trackId: "ccna-200-301", subtopicIds: [sub] })] };
    d = { ...d, tracks: d.tracks.map((t) => (t.id === "scor" ? { ...t, examDate: "2026-12-19" } : t)) };
    d = reducer(d, { t: "ensureQuests", today: T });
    expect(d.quests.map((q) => [q.trackId, q.kind, q.target])).toEqual([
      ["scor", "domain-minutes", 90], ["ccna-200-301", "domain-minutes", 30], ["scor", "domain-lab", 45], ["scor", "raise-weak", 1],
    ]);
    expect(reducer(d, { t: "ensureQuests", today: T })).toBe(d);
  });

  it("a course's quests: a chapter needs a session on it that day, so Done-up-to ticks never count", () => {
    let d = reducer(withCourse(), { t: "startCourse", packId: course.id, doneUpTo: "c2", on: T });
    d = reducer({ ...d, profile: { ...d.profile, activeTrackIds: [course.id], viewTrackId: course.id } }, { t: "ensureQuests", today: T });
    const [chapter, minutes, two] = d.quests;
    expect([chapter.kind, minutes.kind, two.kind]).toEqual(["course-chapter", "course-minutes", "course-chapter"]);
    expect(chapter.label).toBe(`Finish a chapter of ${course.name}`);
    expect(minutes.label).toBe(`30 minutes on ${course.name}`);
    expect(questProgress(chapter, d, course).done).toBe(false);
    // A session on c3, then tick it: the chapter quest is done.
    d = reducer(d, { t: "addEntry", e: entry(`${T}T10:00`, "lab", 30, { trackId: course.id, subtopicIds: ["c3"] }) });
    expect(questProgress(chapter, d, course).done).toBe(false);
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c3", done: true, on: T });
    expect(questProgress(chapter, d, course)).toEqual({ value: 1, done: true });
    expect(questProgress(minutes, d, course)).toEqual({ value: 30, done: true });
    expect(questProgress(two, d, course).done).toBe(false);
    expect(questDoneOn(d)(T)).toBe(true);
    // Ticking a chapter pays no XP of its own: only the session and the quests.
    expect(totalXp(d)).toBe(45 + 2 * 50);
    // A chapter ticked with no session that day doesn't count.
    d = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c4", done: true, on: T });
    expect(questProgress(two, d, course).done).toBe(false);
    expect(paidQuests(d).size).toBeLessThanOrEqual(MAX_QUESTS_XP_PER_DAY);
  });
});

describe("active and viewed tracks", () => {
  const two = () => reducer(withCourse(), { t: "startCourse", packId: course.id, on: T });

  it("viewTrack picks an active track; setActiveTracks orders them and keeps a still-active view", () => {
    let d = two();
    d = reducer(d, { t: "viewTrack", trackId: course.id });
    expect(activeTrack(d)?.id).toBe(course.id);
    expect(reducer(d, { t: "viewTrack", trackId: "nope" })).toBe(d);
    d = reducer(d, { t: "setActiveTracks", ids: [course.id, "scor", "nope", course.id] });
    expect(d.profile).toMatchObject({ activeTrackIds: [course.id, "scor"], viewTrackId: course.id });
    expect(activeTracks(d).map((t) => t.id)).toEqual([course.id, "scor"]);
    d = reducer(d, { t: "setActiveTracks", ids: ["scor"] });
    expect(d.profile).toMatchObject({ activeTrackIds: ["scor"], viewTrackId: "scor" });
    d = reducer(d, { t: "setActiveTracks", ids: [] });
    expect(d.profile).toEqual({ earned: [], activeTrackIds: [] });
  });

  it("setActiveGoal swaps the viewed track for the new one and leaves other active tracks alone", () => {
    const d = reducer(two(), { t: "setActiveGoal", packId: "ccna-200-301" });
    expect(d.profile).toMatchObject({ activeTrackIds: ["ccna-200-301", course.id], viewTrackId: "ccna-200-301" });
    // An already active track is only viewed.
    const v = reducer(d, { t: "setActiveGoal", packId: course.id });
    expect(v.profile).toMatchObject({ activeTrackIds: ["ccna-200-301", course.id], viewTrackId: course.id });
  });

  it("markGoalPassed takes the passed cert off the active tracks and views the next one; a course can't be passed", () => {
    let d = reducer(two(), { t: "markGoalPassed", on: T });
    expect(d.profile).toEqual({ earned: [{ packId: "scor-350-701", on: T }], activeTrackIds: [course.id], viewTrackId: course.id });
    expect(reducer(d, { t: "markGoalPassed", on: T })).toBe(d);
    d = reducer(d, { t: "setActiveTracks", ids: [] });
    expect(reducer(d, { t: "markGoalPassed", on: T })).toBe(d);
  });
});

describe("AI context for a course track", () => {
  it("names the course, platform, skills, chapters done and next, and the log; never confidence or exam pace", () => {
    let d = reducer(withCourse(), { t: "startCourse", packId: course.id, doneUpTo: "c2", on: "2026-12-01" });
    d = reducer(d, { t: "addEntry", e: entry(`${T}T09:00`, "video", 25, { trackId: course.id, subtopicIds: ["c3"], note: "PRIVATE" }) });
    const t = d.tracks.find((x) => x.id === course.id)!;
    const c = buildCoachContext(d, course, t, T);
    expect(c).toContain(`Course: ${course.name} on Custom`);
    expect(c).toContain("Skills: python");
    expect(c).toContain("Chapters done: 2 of 5 (40%)");
    expect(c).toContain("Next chapter: c3 Fixtures");
    expect(c).toContain("c1 | 2026-12-01 | Hello, tests");
    expect(c).toContain("c3 | not yet | Fixtures");
    expect(c).toContain("video 25min [c3]");
    expect(c).not.toContain("PRIVATE");
    for (const word of [/confidence/i, /exam/i, /pace/i, /readiness/i, /target/i]) expect(c).not.toMatch(word);
  });

  it("names the path and says when the course is finished", () => {
    const d = reducer(pathData(), { t: "startPath", pathId: "test-path", packId: "p2", on: T });
    const p1 = PATH[1];
    const c = buildCoachContext(d, p1, d.tracks.find((t) => t.packId === "p1")!, T);
    expect(c).toContain("(part 1 of the Test path path)");
    expect(c).toContain("Next chapter: none, the course is finished");
  });

  it("the coach and quiz prompts speak of a course, not an exam", () => {
    expect(coachSystemFor(course)).toBe(COURSE_COACH_SYSTEM);
    expect(coachSystemFor(scor)).toBe(COACH_SYSTEM);
    const d = reducer(withCourse(), { t: "startCourse", packId: course.id, doneUpTo: "c2", on: "2026-12-01" });
    const q = practiceTestPrompt(d, course, d.tracks.find((x) => x.id === course.id)!, T, [{ subtopicId: "c2", n: 5 }]);
    expect(q).toContain(`the ${course.name} course on Custom`);
    expect(q).toContain('c2 "Assertions" (done): 5 questions');
    expect(q).not.toMatch(/exam/i);
  });
});
