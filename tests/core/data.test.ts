import { describe, expect, it } from "vitest";
import { activePack, activeTrack, defaultData, migrate, reducer } from "../../src/core/data";
import { EARNED_CERT_XP, totalXp } from "../../src/core/xp";
import { parseFolderFile } from "../../src/core/procedures";
import type { AppData, BreakEvent, FocusSession, Project, Theme, WindowFrame, WorkTask } from "../../src/core/types";
import { TRACK, conf, entry, mkData } from "./fixtures";

/** A data.json as written by v1 (SCOR only, no profile, ratings and quests without trackId). */
const V1_FILE = {
  schemaVersion: 1,
  tracks: [{ id: "scor", packId: "scor-350-701", targetConfidence: 4, examDate: "2026-12-26" }],
  entries: [{ id: "e1", at: "2026-12-10T10:00:00Z", trackId: "scor", type: "lab", minutes: 60, subtopicIds: ["2.8"] }],
  confidence: [{ at: "2026-12-10T11:00:00Z", subtopicId: "2.8", value: 3 }],
  sources: [{ id: "boson-exsim-scor", trackId: "scor", kind: "practice-exam", name: "Boson ExSim SCOR", url: "https://www.boson.com" }],
  quests: [{ id: "2026-12-10-domain-lab", day: "2026-12-10", kind: "domain-lab", domainId: "2", target: 20, label: "Lab 20+ min in 2.0 Network Security" }],
  settings: { aiModel: "claude-sonnet-5-5", aiIncludeNotes: true, lastEntryType: "lab", lastMinutes: 60 },
};

describe("data", () => {
  it("imports a folder once, keeps note and run state on reload, and removes only the chosen subtree", () => {
    const at = "2026-12-10T10:00:00Z";
    const item = (id: string, path: string, text: string) => ({ id, importedAt: at, ...parseFolderFile({ kind: "md", text }, path) });
    const files = [item("a", "Vault/IT/Run.md", "1. Go"), item("b", "Vault/IT/Info.md", "Info"), item("c", "Vault/IT2/Info.md", "More")];
    let d = reducer(defaultData(), { t: "addProcedureFolder", files });
    d = reducer(d, { t: "checkStep", id: "a", index: 0, checked: true, at });
    d = reducer(d, { t: "toggleProcedureView", id: "a" });
    d = reducer(d, { t: "addProcedureFolder", files: [item("d", files[0].path, "new")] });
    expect(d.procedures).toHaveLength(3);
    expect(d.procedures[0]).toMatchObject({ asNote: true, steps: [{ checkedAt: at }] });
    expect(migrate(JSON.parse(JSON.stringify(d))).procedures).toEqual(d.procedures);
    expect(reducer(d, { t: "deleteProcedureFolder", path: "Vault/IT" }).procedures).toEqual([files[2]]);
    const repaired = migrate({ ...d, procedures: files.map((p) => ({ ...p, path: "../unsafe.md" })) });
    expect(repaired.procedures).toHaveLength(1);
    expect(repaired.procedures[0].path).toBeUndefined();
  });

  it("defaults: no goal, no tracks, no sources", () => {
    const d = defaultData();
    expect(d.schemaVersion).toBe(4);
    expect(d.profile).toEqual({ earned: [], activeTrackIds: [] });
    expect(d.tracks).toEqual([]);
    expect(d.sources).toEqual([]);
    expect(activeTrack(d)).toBeUndefined();
    expect(activePack(d)).toBeUndefined();
  });

  it("migrates a v1 file to the current version with SCOR as the active goal and nothing earned", () => {
    const m = migrate(structuredClone(V1_FILE));
    expect(m.schemaVersion).toBe(4);
    expect(m.profile).toEqual({ earned: [], activeTrackIds: ["scor"], viewTrackId: "scor" });
    expect(activePack(m)?.id).toBe("scor-350-701");
    expect(m.tracks).toEqual(V1_FILE.tracks);
    expect(m.entries).toEqual(V1_FILE.entries);
    expect(m.confidence).toEqual([{ ...V1_FILE.confidence[0], trackId: "scor" }]);
    expect(m.quests).toEqual([{ ...V1_FILE.quests[0], trackId: "scor" }]);
    expect(m.sources).toEqual(V1_FILE.sources);
    // Fields added later get their default; the old single model becomes the Anthropic one.
    const { aiModel, ...kept } = V1_FILE.settings;
    expect(m.settings).toEqual({ ...defaultData().settings, ...kept, aiModels: { ...defaultData().settings.aiModels, anthropic: aiModel } });
    // Migrating again (the saved v4 file) changes nothing.
    expect(migrate(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });

  it("v1 file with missing fields still gets the SCOR track and its seeded sources", () => {
    const m = migrate({ schemaVersion: 1, entries: [] });
    expect(m.tracks).toEqual([{ id: "scor", packId: "scor-350-701", targetConfidence: 4 }]);
    expect(m.profile.activeTrackIds).toEqual(["scor"]);
    expect(m.sources.map((s) => s.name)).toEqual(["Boson ExSim SCOR", "CBT Nuggets SCOR"]);
    expect(m.settings.aiModels.anthropic).toBeTruthy();
  });

  it("shows tips by default, keeps them hidden once turned off and repairs a bad value", () => {
    expect(defaultData().settings.showTips).toBe(true);
    const load = (showTips: unknown) => migrate({ ...structuredClone(V1_FILE), settings: { ...V1_FILE.settings, showTips } }).settings.showTips;
    expect(load(false)).toBe(false);
    expect(load("no")).toBe(true);
    expect(load(undefined)).toBe(true);
    expect(reducer(defaultData(), { t: "setSettings", s: { showTips: false } }).settings.showTips).toBe(false);
  });

  it("background animation defaults on, keeps an explicit off, and repairs a non-boolean", () => {
    expect(defaultData().settings.backgroundAnimation).toBe(true);
    const off = migrate({ ...structuredClone(V1_FILE), settings: { ...V1_FILE.settings, backgroundAnimation: false } });
    expect(off.settings.backgroundAnimation).toBe(false);
    const bad = migrate({ ...structuredClone(V1_FILE), settings: { ...V1_FILE.settings, backgroundAnimation: "no" } });
    expect(bad.settings.backgroundAnimation).toBe(true);
    const d = reducer(defaultData(), { t: "setSettings", s: { backgroundAnimation: false } });
    expect(d.settings.backgroundAnimation).toBe(false);
  });

  it("migrate rejects garbage and unknown versions", () => {
    expect(() => migrate("nope")).toThrow();
    expect(() => migrate({ schemaVersion: 99 })).toThrow();
  });

  it("migrate drops malformed records instead of crashing later", () => {
    const m = migrate({
      schemaVersion: 1,
      tracks: [{ id: "x", packId: "no-such-pack", targetConfidence: 4 }],
      entries: [
        { id: "ok", at: "2026-12-10T10:00:00Z", trackId: "scor", type: "lab", minutes: 30, subtopicIds: ["2.8"] },
        { id: "no-subs", at: "2026-12-10T10:00:00Z", trackId: "scor", type: "lab", minutes: 30 },
        { id: "bad-type", at: "2026-12-10T10:00:00Z", trackId: "scor", type: "nap", minutes: 30, subtopicIds: [] },
        { id: "bad-date", at: "T12:00:00", trackId: "scor", type: "video", minutes: 30, subtopicIds: [] },
        "garbage",
      ],
      confidence: [{ at: "2026-12-10T10:00:00Z", subtopicId: "1.1", value: 3 }, { at: "x", subtopicId: "1.1", value: 9 }],
    });
    expect(m.tracks[0].packId).toBe("scor-350-701");
    expect(m.entries.map((e) => e.id)).toEqual(["ok"]);
    expect(m.confidence).toHaveLength(1);
  });

  it("v2 migrate drops unknown earned packs, bad dates and a dangling active goal", () => {
    const m = migrate({
      schemaVersion: 2,
      profile: { earned: [{ packId: "scor-350-701", on: "2026-01-05" }, { packId: "nope" }, { packId: "scor-350-701", on: "bad" }], activeTrackId: "gone" },
      tracks: [{ id: "scor", packId: "scor-350-701", targetConfidence: 4 }],
      confidence: [{ at: "2026-12-10T10:00:00Z", subtopicId: "1.1", value: 3 }],
      quests: [{ id: "q", day: "2026-12-10", kind: "raise-weak", target: 1, label: "x" }],
    });
    expect(m.profile).toEqual({ earned: [{ packId: "scor-350-701", on: "2026-01-05" }], activeTrackIds: [] });
    expect(m.confidence).toEqual([]); // v2 ratings must name their track
    expect(m.quests).toEqual([]);
  });

  it("reducer add/edit/delete entries keeps derived XP consistent", () => {
    let d = mkData();
    const e = entry("2026-12-10T10:00", "lab", 60);
    d = reducer(d, { t: "addEntry", e });
    expect(totalXp(d)).toBe(90);
    d = reducer(d, { t: "editEntry", e: { ...e, minutes: 20 } });
    expect(totalXp(d)).toBe(30);
    d = reducer(d, { t: "deleteEntry", id: e.id });
    expect(totalXp(d)).toBe(0);
  });

  it("addEntry remembers last type and minutes", () => {
    const d = reducer(mkData(), { t: "addEntry", e: entry("2026-12-10T10:00", "lab", 45) });
    expect(d.settings).toMatchObject({ lastEntryType: "lab", lastMinutes: 45 });
  });

  it("ensureQuests adds today's quests once per track", () => {
    let d = reducer(mkData(), { t: "ensureQuests", today: "2026-12-11", trackId: TRACK });
    d = reducer(d, { t: "ensureQuests", today: "2026-12-11", trackId: TRACK });
    expect(d.quests).toHaveLength(3);
    expect(d.quests.every((q) => q.trackId === TRACK)).toBe(true);
    // A second track gets its own quests the same day.
    d = reducer({ ...d, tracks: [...d.tracks, { id: "scor-b", packId: "scor-350-701", targetConfidence: 4 }] }, { t: "ensureQuests", today: "2026-12-11", trackId: "scor-b" });
    expect(d.quests).toHaveLength(6);
    expect(new Set(d.quests.map((q) => q.id)).size).toBe(6);
    expect(reducer(d, { t: "ensureQuests", today: "2026-12-11", trackId: "nope" })).toBe(d);
  });

  it("addEntries replaces entries with the same id (re-running a backfill)", () => {
    const e = entry("2026-12-01T12:00", "video", 30, { backfill: true });
    let d = reducer(mkData(), { t: "addEntries", es: [e] });
    d = reducer(d, { t: "addEntries", es: [{ ...e, minutes: 40 }] });
    expect(d.entries).toHaveLength(1);
    expect(d.entries[0].minutes).toBe(40);
  });

  it("setTrack updates a track, or adds it when missing", () => {
    let d = reducer(defaultData(), { t: "setTrack", track: { id: "scor", packId: "scor-350-701", targetConfidence: 4 } });
    d = reducer(d, { t: "setTrack", track: { id: "scor", packId: "scor-350-701", targetConfidence: 3 } });
    expect(d.tracks).toEqual([{ id: "scor", packId: "scor-350-701", targetConfidence: 3 }]);
  });
});

describe("goals and earned certs", () => {
  it("setActiveGoal creates the track once and switching back loses nothing", () => {
    let d = reducer(defaultData(), { t: "setActiveGoal", packId: "scor-350-701", examDate: "2027-02-01" });
    expect(d.tracks).toEqual([{ id: "scor-350-701", packId: "scor-350-701", targetConfidence: 4, examDate: "2027-02-01" }]);
    expect(activeTrack(d)?.id).toBe("scor-350-701");
    const tid = activeTrack(d)!.id;
    d = reducer(d, { t: "addEntry", e: entry("2026-12-10T10:00", "lab", 60, { trackId: tid }) });
    d = reducer(d, { t: "setConfidence", ev: conf("2026-12-10T11:00", "1.1", 3, tid) });
    const before = d;
    d = reducer(d, { t: "setActiveGoal", packId: "scor-350-701" });
    expect(d.tracks).toEqual(before.tracks);
    expect(d.entries).toEqual(before.entries);
    expect(d.confidence).toEqual(before.confidence);
  });

  it("setActiveGoal ignores unknown packs", () => {
    const d = defaultData();
    expect(reducer(d, { t: "setActiveGoal", packId: "nope" })).toBe(d);
  });

  it("setEarned adds, updates and removes an earned cert; unknown packs are ignored", () => {
    let d = reducer(defaultData(), { t: "setEarned", packId: "scor-350-701", earned: true });
    d = reducer(d, { t: "setEarned", packId: "scor-350-701", earned: true, on: "2025-06-01" });
    expect(d.profile.earned).toEqual([{ packId: "scor-350-701", on: "2025-06-01" }]);
    expect(reducer(d, { t: "setEarned", packId: "nope", earned: true })).toBe(d);
    d = reducer(d, { t: "setEarned", packId: "scor-350-701", earned: false });
    expect(d.profile.earned).toEqual([]);
  });

  it("earned certs award trophy XP once, derived, and toggling can't farm it", () => {
    let d: AppData = mkData();
    d = reducer(d, { t: "setEarned", packId: "scor-350-701", earned: true });
    expect(totalXp(d)).toBe(EARNED_CERT_XP);
    d = reducer(d, { t: "setEarned", packId: "scor-350-701", earned: true, on: "2025-01-01" });
    expect(totalXp(d)).toBe(EARNED_CERT_XP);
    d = reducer(d, { t: "setEarned", packId: "scor-350-701", earned: false });
    expect(totalXp(d)).toBe(0);
  });

  it("markGoalPassed earns the active goal, clears it and keeps its track and history", () => {
    let d = mkData({ entries: [entry("2026-12-10T10:00", "lab", 60)] });
    d = reducer(d, { t: "markGoalPassed", on: "2026-12-20" });
    expect(d.profile).toEqual({ earned: [{ packId: "scor-350-701", on: "2026-12-20" }], activeTrackIds: [] });
    expect(activeTrack(d)).toBeUndefined();
    expect(d.tracks).toHaveLength(1);
    expect(d.entries).toHaveLength(1);
    expect(totalXp(d)).toBe(90 + EARNED_CERT_XP);
    // No active goal: nothing to pass.
    expect(reducer(d, { t: "markGoalPassed", on: "2026-12-21" })).toBe(d);
  });

  it("addSourceFromSuggestion adds the pack's suggested source to the track, once", () => {
    let d = mkData();
    d = reducer(d, { t: "addSourceFromSuggestion", trackId: TRACK, name: "CBT Nuggets SCOR" });
    d = reducer(d, { t: "addSourceFromSuggestion", trackId: TRACK, name: "CBT Nuggets SCOR" });
    expect(d.sources).toEqual([
      { id: "scor-cbt-nuggets-scor", trackId: TRACK, kind: "course", name: "CBT Nuggets SCOR", url: "https://www.cbtnuggets.com", sections: [] },
    ]);
    expect(reducer(d, { t: "addSourceFromSuggestion", trackId: TRACK, name: "Not suggested" })).toBe(d);
    expect(reducer(d, { t: "addSourceFromSuggestion", trackId: "nope", name: "CBT Nuggets SCOR" })).toBe(d);
  });

  // CP-12 review: migration must not lose or orphan data.
  it("v1 migration keeps entries and sources whose track id is missing or unknown, on the SCOR track", () => {
    const m = migrate({
      schemaVersion: 1,
      tracks: [{ id: "scor", packId: "scor-350-701" }], // no targetConfidence: still the user's track
      entries: [
        { id: "a", at: "2026-12-10T10:00:00Z", type: "lab", minutes: 30, subtopicIds: ["2.8"] },
        { id: "b", at: "2026-12-10T11:00:00Z", trackId: "old-id", type: "read", minutes: 20, subtopicIds: [] },
        { id: "c", at: "2026-12-10T12:00:00Z", trackId: "scor", type: "read", minutes: 10, subtopicIds: [] },
      ],
      sources: [{ id: "s", kind: "course", name: "Old course" }],
    });
    expect(m.tracks).toEqual([{ id: "scor", packId: "scor-350-701", targetConfidence: 4 }]);
    expect(m.entries.map((e) => [e.id, e.trackId])).toEqual([["a", "scor"], ["b", "scor"], ["c", "scor"]]);
    expect(m.sources.map((s) => [s.id, s.trackId])).toEqual([["s", "scor"]]);
  });

  it("v1 migration keeps the user's track id when it isn't \"scor\"", () => {
    const m = migrate({
      schemaVersion: 1,
      tracks: [{ id: "t1", packId: "scor-350-701", targetConfidence: 3 }],
      entries: [{ id: "a", at: "2026-12-10T10:00:00Z", trackId: "t1", type: "lab", minutes: 30, subtopicIds: [] }],
      confidence: [{ at: "2026-12-10T11:00:00Z", subtopicId: "2.8", value: 3 }],
    });
    expect(m.profile.activeTrackIds).toEqual(["t1"]);
    expect(m.entries[0].trackId).toBe("t1");
    expect(m.confidence[0].trackId).toBe("t1");
  });

  it("migrate keeps a track with a bad exam date or missing target, dropping only the bad field", () => {
    for (const version of [1, 2]) {
      const m = migrate({
        schemaVersion: version,
        profile: { earned: [], activeTrackId: "scor" },
        tracks: [{ id: "scor", packId: "scor-350-701", examDate: "" }, { id: "sec", packId: "secplus-sy0-801", targetConfidence: 5, examDate: "soon" }],
      });
      expect(m.tracks).toEqual([
        { id: "scor", packId: "scor-350-701", targetConfidence: 4 },
        { id: "sec", packId: "secplus-sy0-801", targetConfidence: 5 },
      ]);
      expect(m.profile).toMatchObject({ activeTrackIds: ["scor"], viewTrackId: "scor" });
    }
  });

  // CP-12 review: cross-track leaks.
  it("editEntry never moves an entry to another track", () => {
    const e = entry("2026-12-10T10:00", "lab", 60, { trackId: "sec" });
    let d = mkData({ entries: [e] });
    d = reducer(d, { t: "editEntry", e: { ...e, trackId: TRACK, minutes: 30 } });
    expect(d.entries).toEqual([{ ...e, minutes: 30 }]);
  });

  // CP-12 review: XP farming via earned/passed toggles.
  it("passing, re-studying and passing again, or toggling earned, never awards a trophy twice", () => {
    let d: AppData = mkData();
    d = reducer(d, { t: "markGoalPassed", on: "2026-12-20" });
    d = reducer(d, { t: "setActiveGoal", packId: "scor-350-701" });
    d = reducer(d, { t: "markGoalPassed", on: "2026-12-21" });
    // The second pass renews the cert: the first earned day stays.
    expect(d.profile.earned).toEqual([{ packId: "scor-350-701", on: "2026-12-20", renewals: ["2026-12-21"] }]);
    expect(totalXp(d)).toBe(EARNED_CERT_XP);
    d = reducer(d, { t: "setEarned", packId: "sncf-300-710", earned: true });
    expect(totalXp(d)).toBe(3 * EARNED_CERT_XP); // two certs + CCNP Security
    for (let i = 0; i < 3; i++) {
      d = reducer(d, { t: "setEarned", packId: "sncf-300-710", earned: false });
      d = reducer(d, { t: "setEarned", packId: "sncf-300-710", earned: true });
    }
    expect(totalXp(d)).toBe(3 * EARNED_CERT_XP);
    d = reducer(d, { t: "setEarned", packId: "sncf-300-710", earned: false });
    expect(totalXp(d)).toBe(EARNED_CERT_XP);
  });

  it("replaceAll with duplicate earned certs still counts each trophy once", () => {
    const d = reducer(mkData(), {
      t: "replaceAll",
      data: mkData({ profile: { earned: [{ packId: "scor-350-701" }, { packId: "scor-350-701", on: "2026-01-01" }] } }),
    });
    expect(totalXp(d)).toBe(EARNED_CERT_XP);
  });
});

/** A data.json as written by v2: no projects, tasks, focus data, or the settings added in v3. */
const V2_FILE = {
  schemaVersion: 2,
  profile: { earned: [{ packId: "sncf-300-710", on: "2026-01-05" }], activeTrackId: "scor" },
  tracks: [{ id: "scor", packId: "scor-350-701", targetConfidence: 4, examDate: "2026-12-26" }],
  entries: [{ id: "e1", at: "2026-12-10T10:00:00Z", trackId: "scor", type: "lab", minutes: 60, subtopicIds: ["2.8"] }],
  confidence: [{ at: "2026-12-10T11:00:00Z", trackId: "scor", subtopicId: "2.8", value: 3 }],
  sources: [{ id: "boson-exsim-scor", trackId: "scor", kind: "practice-exam", name: "Boson ExSim SCOR" }],
  quests: [{ id: "2026-12-10-domain-lab", day: "2026-12-10", trackId: "scor", kind: "domain-lab", domainId: "2", target: 20, label: "Lab" }],
  settings: { aiModel: "claude-haiku-5-5", aiIncludeNotes: true, lastEntryType: "lab", lastMinutes: 60, backgroundAnimation: false },
};

const PROJECT: Project = { id: "p1", name: "Firewall refresh", archived: false };
const TASK: WorkTask = { id: "t1", projectId: "p1", title: "Draft change plan", status: "todo" };
const SESSION: FocusSession = {
  id: "f1", start: "2026-12-11T10:00:00.000Z", end: "2026-12-11T10:25:00.000Z",
  kind: "study", trackId: "scor", subtopicId: "2.8", completed: true, entryId: "e1",
};

describe("schema v3", () => {
  it("migrates a v2 file to v3: history kept, empty lists, Design defaults, aiModel moved", () => {
    const m = migrate(structuredClone(V2_FILE));
    expect(m.schemaVersion).toBe(4);
    for (const k of ["tracks", "entries", "confidence", "sources", "quests"] as const) expect(m[k]).toEqual(V2_FILE[k]);
    expect(m.profile).toEqual({ earned: V2_FILE.profile.earned, activeTrackIds: ["scor"], viewTrackId: "scor" });
    expect([m.projects, m.tasks, m.focusSessions, m.breaks]).toEqual([[], [], [], []]);
    expect(m.settings).toEqual({
      aiIncludeNotes: true, lastEntryType: "lab", lastMinutes: 60, backgroundAnimation: false, celebrate: true, showTips: true, checkUpdatesOnStart: true,
      focus: { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, roundsPerLong: 4 },
      focusMusic: "off", focusVolume: 30, musicFollowsTimer: false, spotifyPlaylists: [],
      exercises: { pushups: { reps: 15, enabled: true }, dips: { reps: 10, enabled: true }, pullups: { reps: 5, enabled: true } },
      theme: "phosphor",
      windowFrame: "retro",
      aiProvider: "anthropic",
      aiModels: { anthropic: "claude-haiku-5-5", "claude-code": "", openai: "", xai: "" },
      quizTemplates: {},
    });
    expect("aiModel" in m.settings).toBe(false);
  });

  it("a v3 file round-trips with its projects, tasks, sessions and breaks", () => {
    let d = reducer(mkData(), { t: "upsertProject", p: PROJECT });
    d = reducer(d, { t: "upsertTask", task: { ...TASK, due: "2026-12-20", notes: "n" } });
    d = reducer(d, { t: "addFocusSession", session: SESSION });
    d = reducer(d, { t: "addBreak", b: { at: "2026-12-11T10:26:00.000Z", exercise: "water", reps: 1, result: "done" } });
    d = reducer(d, { t: "setSettings", s: { theme: "amber", aiProvider: "xai" } });
    d = reducer(d, { t: "setAiModel", provider: "xai", model: "some-model" });
    expect(migrate(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });

  it("an unknown theme or provider falls back to the default, on load and on change", () => {
    const m = migrate({ ...structuredClone(V2_FILE), schemaVersion: 3, settings: { theme: "hotdog", aiProvider: "skynet" } });
    expect(m.settings.theme).toBe("phosphor");
    expect(m.settings.aiProvider).toBe("anthropic");
    const d = reducer(mkData(), { t: "setSettings", s: { theme: "hotdog" as Theme } });
    expect(d.settings.theme).toBe("phosphor");
  });

  it.each(["synthwave", "ghost", "nightshift", "daylight"])("the %s theme is kept on load and on change", (theme) => {
    const m = migrate({ ...structuredClone(V2_FILE), schemaVersion: 3, settings: { theme } });
    expect(m.settings.theme).toBe(theme);
    const d = reducer(mkData(), { t: "setSettings", s: { theme: theme as Theme } });
    expect(d.settings.theme).toBe(theme);
  });

  it("a file from before the window frame setting gets the retro frame; a chosen or bad value is handled", () => {
    expect(migrate(structuredClone(V2_FILE)).settings.windowFrame).toBe("retro");
    const off = migrate({ ...structuredClone(V2_FILE), schemaVersion: 3, settings: { windowFrame: "standard" } });
    expect(off.settings.windowFrame).toBe("standard");
    const bad = migrate({ ...structuredClone(V2_FILE), schemaVersion: 3, settings: { windowFrame: "none" } });
    expect(bad.settings.windowFrame).toBe("retro");
    const d = reducer(mkData(), { t: "setSettings", s: { windowFrame: "standard" } });
    expect(d.settings.windowFrame).toBe("standard");
    expect(reducer(d, { t: "setSettings", s: { windowFrame: "x" as WindowFrame } }).settings.windowFrame).toBe("retro");
  });

  it("remembers focus music and volume, defaulting to silence for unknown tracks", () => {
    const d = reducer(defaultData(), { t: "setSettings", s: { focusMusic: "lofi", focusVolume: 42 } });
    expect(migrate(d).settings).toMatchObject({ focusMusic: "lofi", focusVolume: 42 });
    expect(reducer(d, { t: "setSettings", s: { focusMusic: "classical", focusVolume: 110 } }).settings)
      .toMatchObject({ focusMusic: "classical", focusVolume: 100 });
    expect(migrate({ ...d, settings: { ...d.settings, focusMusic: "mozart" } }).settings)
      .toMatchObject({ focusMusic: "classical", focusVolume: 42 });
    expect(migrate({ ...d, settings: { focusMusic: "unknown", focusVolume: "loud" } }).settings)
      .toMatchObject({ focusMusic: "off", focusVolume: 30 });
    expect(reducer(d, { t: "setSettings", s: { focusVolume: -1 } }).settings.focusVolume).toBe(0);
  });

  it("keeps timer following opt-in and remembers the choice without saving playback", () => {
    const d = defaultData();
    expect(d.settings.musicFollowsTimer).toBe(false);
    expect(migrate({ ...d, settings: { focusMusic: "lofi", focusVolume: 42 } }).settings)
      .toMatchObject({ focusMusic: "lofi", focusVolume: 42, musicFollowsTimer: false });
    const enabled = reducer(d, { t: "setSettings", s: { musicFollowsTimer: true } });
    expect(migrate(enabled).settings.musicFollowsTimer).toBe(true);
    expect(migrate({ ...d, settings: { musicFollowsTimer: "yes" } }).settings.musicFollowsTimer).toBe(false);
  });

  it("remembers Windows media and only keeps valid, unique Spotify playlist shortcuts", () => {
    const link = { name: "Study", url: "https://open.spotify.com/playlist/37i9dQZF1DX8NTLI2TtZa6" };
    const d = reducer(defaultData(), { t: "setSettings", s: {
      focusMusic: "windows", spotifyPlaylists: [{ ...link, url: `${link.url}?si=private` }, link],
    } });
    expect(migrate(d).settings).toMatchObject({ focusMusic: "windows", spotifyPlaylists: [link] });
    expect(migrate({ ...d, settings: { spotifyPlaylists: [null, {}, { ...link, url: "file:///music" }, link] } })
      .settings.spotifyPlaylists).toEqual([link]);
  });

  it("repairs bad focus, exercise and model settings", () => {
    const m = migrate({
      schemaVersion: 3,
      settings: {
        focus: { focusMin: 500, shortBreakMin: 0, longBreakMin: "long", roundsPerLong: 3.6 },
        exercises: { pushups: { reps: -4, enabled: "yes" }, dips: null, pullups: { reps: 8, enabled: false } },
        aiModels: { anthropic: "", openai: 7, xai: "m" },
      },
    });
    expect(m.settings.focus).toEqual({ focusMin: 90, shortBreakMin: 1, longBreakMin: 15, roundsPerLong: 4 });
    expect(m.settings.exercises).toEqual({ pushups: { reps: 1, enabled: true }, dips: { reps: 10, enabled: true }, pullups: { reps: 8, enabled: false } });
    expect(m.settings.aiModels).toEqual({ anthropic: "claude-opus-5-5", "claude-code": "", openai: "", xai: "m" });
  });

  it("drops unusable work records and repairs the rest", () => {
    const m = migrate({
      schemaVersion: 3,
      projects: [{ id: "p1" }, { name: "no id" }, "junk"],
      tasks: [{ id: "t1", projectId: "p1", status: "blocked", due: "soon", notes: 4 }, { id: "t2", title: "no project" }],
      focusSessions: [SESSION, { ...SESSION, id: "bad-end", end: "x" }, { ...SESSION, id: "bad-kind", kind: "nap" }],
      breaks: [{ at: "2026-12-11T10:26:00Z", exercise: "squats", reps: 5, result: "done" }, { at: "x", exercise: "dips", reps: 5, result: "done" }],
    });
    expect(m.projects).toEqual([{ id: "p1", name: "Untitled project", archived: false }]);
    expect(m.tasks).toEqual([{ id: "t1", projectId: "p1", title: "Untitled task", status: "todo" }]);
    expect(m.focusSessions).toEqual([SESSION]);
    expect(m.breaks).toEqual([]);
  });

  it("upsertProject adds, renames and archives; a blank name is ignored", () => {
    let d = reducer(mkData(), { t: "upsertProject", p: PROJECT });
    d = reducer(d, { t: "upsertProject", p: { ...PROJECT, name: "Renamed", archived: true } });
    expect(d.projects).toEqual([{ id: "p1", name: "Renamed", archived: true }]);
    expect(reducer(d, { t: "upsertProject", p: { ...PROJECT, name: "  " } })).toBe(d);
  });

  it("upsertTask adds, edits and moves; needs a title and a known project", () => {
    let d = reducer(mkData(), { t: "upsertProject", p: PROJECT });
    d = reducer(d, { t: "upsertTask", task: TASK });
    d = reducer(d, { t: "upsertTask", task: { ...TASK, status: "doing", due: "2026-12-20" } });
    expect(d.tasks).toEqual([{ ...TASK, status: "doing", due: "2026-12-20" }]);
    expect(reducer(d, { t: "upsertTask", task: { ...TASK, title: "" } })).toBe(d);
    expect(reducer(d, { t: "upsertTask", task: { ...TASK, id: "t2", projectId: "nope" } })).toBe(d);
  });

  it("addFocusSession records a round once per id and leaves XP to the log", () => {
    let d = reducer(mkData(), { t: "addFocusSession", session: SESSION });
    d = reducer(d, { t: "addFocusSession", session: { ...SESSION, completed: false } });
    expect(d.focusSessions).toEqual([{ ...SESSION, completed: false }]);
    expect(totalXp(d)).toBe(0);
    expect(reducer(d, { t: "addFocusSession", session: { ...SESSION, end: "x" } })).toBe(d);
  });

  it("addBreak appends done and skipped prompts; an invalid one is ignored", () => {
    const b: BreakEvent = { at: "2026-12-11T10:26:00.000Z", exercise: "pushups", reps: 15, result: "done" };
    let d = reducer(mkData(), { t: "addBreak", b });
    d = reducer(d, { t: "addBreak", b: { ...b, result: "skipped" } });
    expect(d.breaks).toEqual([b, { ...b, result: "skipped" }]);
    expect(reducer(d, { t: "addBreak", b: { ...b, reps: -1 } })).toBe(d);
  });

  it("setFocus changes only the given numbers, clamped to their ranges", () => {
    let d = reducer(mkData(), { t: "setFocus", focus: { focusMin: 50 } });
    expect(d.settings.focus).toEqual({ focusMin: 50, shortBreakMin: 5, longBreakMin: 15, roundsPerLong: 4 });
    d = reducer(d, { t: "setFocus", focus: { focusMin: Number.NaN, roundsPerLong: 99 } });
    expect(d.settings.focus).toMatchObject({ focusMin: 50, roundsPerLong: 8 });
  });

  it("setExercise changes one exercise's reps or switch", () => {
    let d = reducer(mkData(), { t: "setExercise", exercise: "dips", reps: 12 });
    d = reducer(d, { t: "setExercise", exercise: "dips", enabled: false });
    expect(d.settings.exercises.dips).toEqual({ reps: 12, enabled: false });
    expect(d.settings.exercises.pushups).toEqual({ reps: 15, enabled: true });
    d = reducer(d, { t: "setExercise", exercise: "dips", reps: Number.NaN });
    expect(d.settings.exercises.dips.reps).toBe(12);
  });

  it("setAiModel keeps a model per provider, so switching back loses nothing", () => {
    let d = reducer(mkData(), { t: "setAiModel", provider: "openai", model: " other-model " });
    d = reducer(d, { t: "setSettings", s: { aiProvider: "openai" } });
    d = reducer(d, { t: "setSettings", s: { aiProvider: "anthropic" } });
    expect(d.settings.aiModels).toMatchObject({ anthropic: "claude-opus-5-5", openai: "other-model" });
  });
});

describe("saved focus timer", () => {
  const RUNNING = {
    phase: "focus", done: 2, id: "r1", target: { kind: "study", trackId: "scor", subtopicId: "2.8" },
    startedAt: "2026-12-11T10:00:00.000Z", endsAt: "2026-12-11T10:25:00.000Z", pausedAt: "2026-12-11T10:05:00.000Z",
  };

  it("a v2 file, or a v3 file saved before the timer was kept, starts idle with no prompt", () => {
    expect(migrate(structuredClone(V2_FILE)).focusRun).toEqual({ state: { phase: "idle", done: 0 }, prompt: [] });
    expect(migrate({ ...structuredClone(V2_FILE), schemaVersion: 3 }).focusRun).toEqual({ state: { phase: "idle", done: 0 }, prompt: [] });
  });

  it("keeps a running round and its prompt across a save and load", () => {
    const focusRun = { state: RUNNING, prompt: [{ exercise: "dips", reps: 10 }, { exercise: "water", reps: 1 }] };
    expect(migrate({ ...structuredClone(V2_FILE), schemaVersion: 3, focusRun }).focusRun).toEqual(focusRun);
  });

  it("turns a malformed round into idle, keeping the round count, and drops bad prompt items", () => {
    const m = migrate({
      ...structuredClone(V2_FILE), schemaVersion: 3,
      focusRun: { state: { ...RUNNING, endsAt: "soon" }, prompt: [{ exercise: "burpees", reps: 3 }, { exercise: "water", reps: 1 }] },
    });
    expect(m.focusRun).toEqual({ state: { phase: "idle", done: 2 }, prompt: [{ exercise: "water", reps: 1 }] });
    expect(migrate({ ...structuredClone(V2_FILE), schemaVersion: 3, focusRun: { state: { phase: "focus", target: { kind: "work" } } } }).focusRun.state)
      .toEqual({ phase: "idle", done: 0 });
  });
});
