import { describe, expect, it } from "vitest";
import { achievements, newlyUnlocked } from "../../src/core/achievements";
import { addDays } from "../../src/core/dates";
import { loadPack } from "../../src/core/packs";
import type { AppData, BreakEvent, BreakKind, Day, FocusSession, LogEntry, WorkTask } from "../../src/core/types";
import { paidQuests, totalXp, trophyXp, xpByEntry } from "../../src/core/xp";
import { QUEST_XP } from "../../src/core/quests";
import { allConf, conf, entry, mkData, pack } from "./fixtures";

const TODAY = "2026-12-12";
/** SCOR publishes no passing score, so the exam tests study a pack that does. */
const saa = loadPack("aws-saa-c03");
const saaTrack = { id: "saa", packId: saa.id, targetConfidence: 4 };
const get = (data: AppData, id: string) => achievements(data, TODAY).find((a) => a.id === id)!;
const unlocked = (data: AppData, id: string) => get(data, id).unlocked;

/** `n` study days in a row ending today. */
const days = (n: number, minutes = 15, extra: Partial<LogEntry> = {}): LogEntry[] =>
  Array.from({ length: n }, (_, i) => entry(`${addDays(TODAY, -i)}T12:00:00`, "read", minutes, extra));

const sessions = (n: number, minutes = 25, over: Partial<FocusSession> = {}): FocusSession[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `s${i}`, kind: "free", completed: true,
    start: "2026-12-01T10:00:00.000Z",
    end: new Date(Date.parse("2026-12-01T10:00:00.000Z") + minutes * 60_000).toISOString(),
    ...over,
  }));

const brk = (exercise: BreakKind, reps: number, day: Day = TODAY, result: BreakEvent["result"] = "done"): BreakEvent =>
  ({ at: `${day}T12:00:00`, exercise, reps, result });

const tasks = (n: number, status: WorkTask["status"] = "done", projectId = "p1"): WorkTask[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${projectId}-${status}-${i}`, projectId, title: "t", status }));
const project = { id: "p1", name: "P", archived: false };

describe("achievements", () => {
  it("all start locked on empty data, with unique ids", () => {
    const all = achievements(mkData(), TODAY);
    expect(all).toHaveLength(19);
    expect(all.filter((a) => a.unlocked)).toEqual([]);
    expect(new Set(all.map((a) => a.id)).size).toBe(all.length);
  });

  it("first entry: any logged session, backfill included", () => {
    expect(unlocked(mkData({ entries: days(1, 1, { backfill: true }) }), "first-entry")).toBe(true);
  });

  it.each([7, 30, 100])("%i-day streak: the best streak, which stays after it breaks", (n) => {
    const id = `streak-${n}`;
    expect(get(mkData({ entries: days(n - 1) }), id)).toMatchObject({ unlocked: false, have: n - 1, need: n });
    expect(unlocked(mkData({ entries: days(n) }), id)).toBe(true);
    const old = days(n).map((e) => ({ ...e, at: `${addDays(e.at.slice(0, 10), -60)}T12:00:00` }));
    expect(unlocked(mkData({ entries: old }), id)).toBe(true);
    expect(unlocked(mkData({ entries: days(n, 15, { backfill: true }) }), id)).toBe(false);
  });

  it("every domain: a logged topic in each domain of one track's pack", () => {
    const one = pack.domains.map((d) => pack.subtopics.find((s) => s.domainId === d.id)!.id);
    const log = (ids: string[]) => ids.map((id) => entry(`${TODAY}T12:00:00`, "read", 10, { subtopicIds: [id] }));
    const n = pack.domains.length;
    expect(get(mkData({ entries: log(one.slice(1)) }), "all-domains")).toMatchObject({ unlocked: false, have: n - 1, need: n });
    expect(unlocked(mkData({ entries: log(one) }), "all-domains")).toBe(true);
    const elsewhere = log(one).map((e) => ({ ...e, trackId: "other" }));
    expect(unlocked(mkData({ entries: elsewhere }), "all-domains")).toBe(false);
  });

  it("all confident: every subtopic's current rating is 4 or more", () => {
    const n = pack.subtopics.length;
    const at = "2026-12-01T10:00:00Z";
    expect(unlocked(mkData({ confidence: allConf(at, 4) }), "all-confident")).toBe(true);
    const dropped = [...allConf(at, 5), conf("2026-12-02T10:00:00Z", pack.subtopics[0].id, 3)];
    expect(get(mkData({ confidence: dropped }), "all-confident")).toMatchObject({ unlocked: false, have: n - 1, need: n });
  });

  it("passing practice exam: a score at or above the pack's passing score", () => {
    const pass = saa.passingScore!;
    const exam = (score: number) =>
      mkData({ tracks: [saaTrack], entries: [entry(`${TODAY}T12:00:00`, "practice-exam", 60, { score, trackId: "saa" })] });
    expect(get(exam(pass - 1), "exam-pass")).toMatchObject({ unlocked: false, have: pass - 1, need: pass });
    expect(unlocked(exam(pass), "exam-pass")).toBe(true);
  });

  it("passing practice exam: stays locked when the pack publishes no passing score", () => {
    expect(pack.passingScore).toBeUndefined();
    const data = mkData({
      entries: [entry(`${TODAY}T12:00:00`, "practice-exam", 60, { score: 1000 })],
    });
    expect(unlocked(data, "exam-pass")).toBe(false);
  });

  it("first round: a completed focus round of any kind", () => {
    expect(unlocked(mkData({ focusSessions: sessions(1, 25, { completed: false }) }), "first-round")).toBe(false);
    expect(unlocked(mkData({ focusSessions: sessions(1) }), "first-round")).toBe(true);
  });

  it("100 rounds: completed rounds only", () => {
    expect(get(mkData({ focusSessions: sessions(99) }), "rounds-100")).toMatchObject({ unlocked: false, have: 99 });
    expect(unlocked(mkData({ focusSessions: sessions(100) }), "rounds-100")).toBe(true);
  });

  it("50 hours: minutes of completed rounds", () => {
    expect(get(mkData({ focusSessions: sessions(1, 2999) }), "hours-50")).toMatchObject({ unlocked: false, have: 49, need: 50 });
    expect(unlocked(mkData({ focusSessions: sessions(1, 3000) }), "hours-50")).toBe(true);
    expect(unlocked(mkData({ focusSessions: sessions(1, 3000, { completed: false }) }), "hours-50")).toBe(false);
  });

  it.each(["pushups", "dips", "pullups"] as const)("100 and 1,000 %s: reps of breaks done", (ex) => {
    const data = (reps: number, result: BreakEvent["result"] = "done") => mkData({ breaks: [brk(ex, reps, TODAY, result)] });
    expect(unlocked(data(99), `${ex}-100`)).toBe(false);
    expect(unlocked(data(100), `${ex}-100`)).toBe(true);
    expect(unlocked(data(999), `${ex}-1000`)).toBe(false);
    expect(unlocked(data(1000), `${ex}-1000`)).toBe(true);
    expect(unlocked(data(1000, "skipped"), `${ex}-100`)).toBe(false);
  });

  it("8 glasses of water: on one local day", () => {
    const glasses = (n: number, day: Day) => Array.from({ length: n }, () => brk("water", 1, day));
    const split = mkData({ breaks: [...glasses(7, TODAY), ...glasses(7, "2026-12-11")] });
    expect(get(split, "water-8")).toMatchObject({ unlocked: false, have: 7, need: 8 });
    expect(unlocked(mkData({ breaks: glasses(8, "2026-12-01") }), "water-8")).toBe(true);
  });

  it("first project done: a project with tasks, all of them done", () => {
    expect(unlocked(mkData({ projects: [project] }), "first-project")).toBe(false);
    expect(unlocked(mkData({ projects: [project], tasks: [...tasks(2), ...tasks(1, "doing")] }), "first-project")).toBe(false);
    expect(unlocked(mkData({ projects: [{ ...project, archived: true }], tasks: tasks(2) }), "first-project")).toBe(true);
  });

  it("50 tasks done", () => {
    expect(get(mkData({ tasks: [...tasks(49), ...tasks(5, "todo")] }), "tasks-50")).toMatchObject({ unlocked: false, have: 49 });
    expect(unlocked(mkData({ tasks: tasks(50) }), "tasks-50")).toBe(true);
  });

  it("no achievement changes total XP", () => {
    const data = mkData({
      tracks: [...mkData().tracks, saaTrack],
      entries: [
        ...days(100),
        ...pack.domains.map((d) => entry(`${TODAY}T13:00:00`, "read", 5, { subtopicIds: [pack.subtopics.find((s) => s.domainId === d.id)!.id] })),
        entry(`${TODAY}T14:00:00`, "practice-exam", 60, { score: saa.scoreScale, trackId: "saa" }),
      ],
      confidence: allConf("2026-12-01T10:00:00Z", 5),
      focusSessions: sessions(100, 30),
      breaks: [
        brk("pushups", 1000), brk("dips", 1000), brk("pullups", 1000),
        ...Array.from({ length: 8 }, () => brk("water", 1)),
      ],
      projects: [project],
      tasks: tasks(50),
    });
    const before = JSON.stringify(data);
    expect(achievements(data, TODAY).filter((a) => !a.unlocked)).toEqual([]);
    expect(JSON.stringify(data)).toBe(before);
    // XP is still exactly sessions, quests and trophies.
    const logged = [...xpByEntry(data).values()].reduce((a, b) => a + b, 0);
    expect(totalXp(data)).toBe(logged + paidQuests(data).size * QUEST_XP + trophyXp(data.profile));
    // Fitness, focus and work achievements add nothing on top of an empty log.
    expect(totalXp({ ...data, entries: [], confidence: [] })).toBe(0);
  });
});

describe("newlyUnlocked", () => {
  it("lists what is unlocked now and wasn't seen before", () => {
    const all = achievements(mkData({ entries: days(1) }), TODAY);
    expect(newlyUnlocked(all, new Set()).map((a) => a.id)).toEqual(["first-entry"]);
    expect(newlyUnlocked(all, new Set(["first-entry"]))).toEqual([]);
  });
});
