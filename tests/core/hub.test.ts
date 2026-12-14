import { describe, expect, it } from "vitest";
import coursePackJson from "../fixtures/course-pack.json";
import { briefPrompt } from "../../src/core/aiContext";
import { coursePaths, lastTicked } from "../../src/core/courses";
import { defaultData, lastUsedTrack, migrate, reducer } from "../../src/core/data";
import type { CertTrack, CoursePack } from "../../src/core/types";
import { entry, mkData, pack as scor, TRACK } from "./fixtures";

const T = "2026-12-12";
const course = coursePackJson as CoursePack;
const track = (chaptersDone: Record<string, string>): CertTrack => ({ id: course.id, packId: course.id, targetConfidence: 4, chaptersDone });

describe("startCert: a second cert beside the active tracks", () => {
  it("adds the cert at the end of the active tracks and leaves the viewed one alone", () => {
    const d = reducer(mkData(), { t: "startCert", packId: "ccna-200-301" });
    expect(d.profile.activeTrackIds).toEqual([TRACK, "ccna-200-301"]);
    expect(d.profile.viewTrackId).toBe(TRACK);
    expect(reducer(d, { t: "startCert", packId: "ccna-200-301" }).tracks).toHaveLength(2);
  });

  it("picks an inactive track back up and views it when nothing else is active", () => {
    const none = reducer(mkData(), { t: "setActiveTracks", ids: [] });
    const d = reducer(none, { t: "startCert", packId: "scor-350-701" });
    expect(d.tracks).toHaveLength(1);
    expect(d.profile).toMatchObject({ activeTrackIds: [TRACK], viewTrackId: TRACK });
  });

  it("ignores courses and unknown packs", () => {
    const d = mkData({ customPacks: [structuredClone(course)] });
    expect(reducer(d, { t: "startCert", packId: course.id })).toBe(d);
    expect(reducer(d, { t: "startCert", packId: "nope" })).toBe(d);
  });
});

describe("passing an active cert that isn't the viewed one", () => {
  it("earns that cert and keeps the viewed track", () => {
    const two = reducer(mkData(), { t: "startCert", packId: "ccna-200-301" });
    const d = reducer(two, { t: "markGoalPassed", on: T, trackId: "ccna-200-301" });
    expect(d.profile.earned).toEqual([{ packId: "ccna-200-301", on: T }]);
    expect(d.profile).toMatchObject({ activeTrackIds: [TRACK], viewTrackId: TRACK });
  });

  it("ignores an unknown track", () => {
    const d = mkData();
    expect(reducer(d, { t: "markGoalPassed", on: T, trackId: "nope" })).toBe(d);
  });
});

describe("last logged track", () => {
  it("is remembered when a session is added, not when one is edited", () => {
    const e = entry("2026-12-12T10:00:00.000Z", "read", 20, { trackId: "other" });
    const d = reducer(mkData(), { t: "addEntry", e });
    expect(d.settings.lastTrackId).toBe("other");
    expect(reducer(d, { t: "editEntry", e: { ...e, trackId: TRACK } }).settings.lastTrackId).toBe("other");
  });

  it("is absent in older files and dropped when it isn't text", () => {
    const old = { ...structuredClone(mkData()), schemaVersion: 3 };
    expect("lastTrackId" in migrate(old).settings).toBe(false);
    const bad = { ...defaultData(), settings: { ...defaultData().settings, lastTrackId: 7 } };
    expect("lastTrackId" in migrate(bad).settings).toBe(false);
    const good = { ...defaultData(), settings: { ...defaultData().settings, lastTrackId: scor.id } };
    expect(migrate(good).settings.lastTrackId).toBe(scor.id);
  });
});

describe("lastUsedTrack", () => {
  it("is the last logged track while active, else the viewed one", () => {
    const two = reducer(mkData(), { t: "startCert", packId: "ccna-200-301" });
    expect(lastUsedTrack(two)?.id).toBe(TRACK);
    const logged = reducer(two, { t: "addEntry", e: entry("2026-12-12T10:00:00.000Z", "read", 5, { trackId: "ccna-200-301" }) });
    expect(lastUsedTrack(logged)?.id).toBe("ccna-200-301");
    expect(lastUsedTrack(reducer(logged, { t: "setActiveTracks", ids: [TRACK] }))?.id).toBe(TRACK);
    expect(lastUsedTrack(defaultData())).toBeUndefined();
  });
});

describe("lastTicked", () => {
  it("is the latest ticked chapter, ties going to the later one in course order", () => {
    expect(lastTicked(course, track({}))).toBeUndefined();
    expect(lastTicked(course, track({ c1: T, c2: T }))?.id).toBe("c2");
    expect(lastTicked(course, track({ c4: "2026-12-01", c1: T }))?.id).toBe("c1");
    expect(lastTicked(course, track({ gone: T }))).toBeUndefined();
  });
});

describe("coursePaths", () => {
  const inPath = (id: string, order: number): CoursePack => ({ ...structuredClone(course), id, paths: [{ id: "p", name: "A path", order }] });

  it("lists each path once with its courses in order", () => {
    expect(coursePaths([scor, course])).toEqual([]);
    const paths = coursePaths([inPath("b", 2), course, inPath("a", 1)]);
    expect(paths.map((p) => [p.id, p.name, p.courses.map((c) => c.id)])).toEqual([["p", "A path", ["a", "b"]]]);
  });
});

describe("the daily plan prompt", () => {
  it("asks about chapters for a course and keeps the exam wording for a cert", () => {
    expect(briefPrompt("CTX", course)).toContain("chapter");
    expect(briefPrompt("CTX", course)).not.toContain("days left");
    expect(briefPrompt("CTX", scor)).toBe(briefPrompt("CTX"));
  });
});
