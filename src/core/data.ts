import { IDLE, answerPrompt, runCommand, type FocusCommand } from "./focus";
import { playlistUrl } from "./focusMusic";
import { firstUnfinishedInPath, pathCourses, pathOrder, setLessonStep, tickChapter, tickLesson, ticksUpTo } from "./courses";
import {
  degreeTracksOf, deleteTerm, setActiveDegree, setCourseState, setTargetDate, startDegree, switchDegree, upsertTerm,
} from "./degree";
import { checkPack, findPack, listPacks, loadPack, packDeleteBlock } from "./packs";
import { cleanDegree, customDegreesOf, degreeErrors, isBundledDegree } from "./packs/degrees";
import { proceduresOf, resetRun, setStep } from "./procedures";
import { latestCheck, MAX_OFFSET } from "./readiness";
import { addStems, MAX_OPEN_TESTS, MAX_TEST_HISTORY, openTestsOf, recentStemsOf, testHistoryOf } from "./testSession";
import { generateQuests, planDay } from "./quests";
import {
  AI_PROVIDERS, BREAK_KINDS, ENTRY_TYPES, EXERCISES, FOCUS_KINDS, FOCUS_MUSIC, TASK_STATUSES, THEMES, WINDOW_FRAMES, isCertPack, isCoursePack,
  type AiProvider, type AppData, type BreakEvent, type CeCredit, type CertTrack, type ConfidenceEvent, type CoursePack, type Day,
  type DegreeCourseState, type DegreePack, type DegreeTerm, type EarnedCert,
  type EntryType, type Exercise, type ExerciseSettings, type FocusRun, type FocusSession, type FocusSettings, type FocusTarget,
  type LogEntry, type Pack, type Procedure, type Profile, type Project, type Quest, type RoundState, type Settings, type Source,
  type QuizTemplateKind, type ReadinessCheck, type SetupDraft, type TestSession, type Todo, type WorkTask,
} from "./types";
import type { OnboardingPlan, OnboardingStep } from "./onboarding";

export function newId(): string {
  return globalThis.crypto.randomUUID();
}

const DEFAULT_SETTINGS: Settings = {
  aiIncludeNotes: false, lastEntryType: "read", lastMinutes: 30, backgroundAnimation: true, celebrate: true, showTips: true,
  checkUpdatesOnStart: true,
  focus: { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, roundsPerLong: 4 },
  focusMusic: "off", focusVolume: 30, musicFollowsTimer: false, spotifyPlaylists: [],
  exercises: { pushups: { reps: 15, enabled: true }, dips: { reps: 10, enabled: true }, pullups: { reps: 5, enabled: true } },
  theme: "phosphor",
  windowFrame: "retro",
  aiProvider: "anthropic",
  aiModels: { anthropic: "claude-opus-5-5", "claude-code": "", openai: "", xai: "" },
  quizTemplates: {},
};
/** Longest practice-test prompt template the user may save. */
export const MAX_TEMPLATE = 8000;
/** Allowed [min, max] of each focus number. */
export const FOCUS_LIMITS: Record<keyof FocusSettings, [number, number]> = {
  focusMin: [5, 90], shortBreakMin: [1, 30], longBreakMin: [1, 30], roundsPerLong: [2, 8],
};
const MAX_REPS = 999;
const DEFAULT_TARGET = 4;

/** Fresh install: no goal, no tracks, no sources. The app asks for a goal first. */
export function defaultData(): AppData {
  return {
    schemaVersion: 4,
    profile: { earned: [], activeTrackIds: [] },
    tracks: [],
    entries: [],
    confidence: [],
    sources: [],
    quests: [],
    projects: [],
    tasks: [],
    todos: [],
    focusSessions: [],
    breaks: [],
    focusRun: { state: IDLE, prompt: [] },
    settings: settingsOf({}),
    customPacks: [],
    procedures: [],
    degrees: [],
    customDegrees: [],
    testHistory: [],
    recentStems: {},
  };
}

/** The viewed track ("Viewing": Blueprint, Sources and History show it), if one is set. */
export function activeTrack(data: AppData): CertTrack | undefined {
  const id = data.profile.viewTrackId;
  return id === undefined ? undefined : data.tracks.find((t) => t.id === id);
}

/** The viewed track's pack, if one is set. */
export function activePack(data: AppData): Pack | undefined {
  const t = activeTrack(data);
  return t ? loadPack(t.packId, data.customPacks) : undefined;
}

/** Every active track, in the order the user arranged them (Today's order). */
export function activeTracks(data: AppData): CertTrack[] {
  return (data.profile.activeTrackIds ?? []).flatMap((id) => data.tracks.filter((t) => t.id === id));
}

/** The track a new session or study round starts on: the last one logged while still active, else the viewed one. */
export function lastUsedTrack(data: AppData): CertTrack | undefined {
  return activeTracks(data).find((t) => t.id === data.settings.lastTrackId) ?? activeTrack(data);
}

/** v1 files were SCOR-only: one track and no profile. */
const V1_TRACK: CertTrack = { id: "scor", packId: "scor-350-701", targetConfidence: DEFAULT_TARGET };
const V1_SOURCES: Source[] = [
  { id: "boson-exsim-scor", trackId: "scor", kind: "practice-exam", name: "Boson ExSim SCOR", url: "https://www.boson.com" },
  { id: "cbt-nuggets-scor", trackId: "scor", kind: "course", name: "CBT Nuggets SCOR", url: "https://www.cbtnuggets.com", sections: [] },
];

/** Accept a parsed file (v1 to v4) and return valid v4 AppData, filling missing fields. Throws on unknown shape. */
export function migrate(raw: unknown): AppData {
  if (!raw || typeof raw !== "object") throw new Error("Data file is not an object");
  const r = raw as Record<string, unknown>;
  if (r.schemaVersion === 1) return migrateV1(r);
  // v3 only adds lists and settings, so a v2 file reads the same way and gets the defaults.
  // v4 replaces the one `activeTrackId` with `activeTrackIds` and `viewTrackId` (profileOf).
  if (r.schemaVersion !== 2 && r.schemaVersion !== 3 && r.schemaVersion !== 4) throw new Error(`Unsupported data version: ${String(r.schemaVersion)}`);
  const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  // Drop anything malformed here, so a hand-edited or foreign file can't crash rendering later.
  // Imported packs come first: a track or trophy is only kept when its pack is known.
  const customPacks = customPacksOf(r.customPacks);
  const tracks = uniqueById(arr(r.tracks).map(normTrack).filter((t) => isTrack(t, customPacks)));
  const p = obj(r.profile) ? r.profile : {};
  const earned = uniqueBy(arr(p.earned).map(normEarned).filter((e) => isEarned(e, customPacks)), (e) => e.packId);
  // Degrees: custom programs first, then the tracks on known programs; a pursued degree must be one of them.
  const customDegrees = customDegreesOf(r.customDegrees);
  const degrees = degreeTracksOf(r.degrees, customDegrees);
  const degreeId = typeof p.degreeId === "string" && degrees.some((t) => t.id === p.degreeId) ? { degreeId: p.degreeId } : {};
  return {
    schemaVersion: 4,
    profile: { ...profileOf(p, earned, tracks), ...degreeId },
    tracks,
    entries: arr(r.entries).filter(isEntry),
    confidence: arr(r.confidence).filter(isConfidence),
    sources: arr(r.sources).filter(isSource),
    quests: arr(r.quests).filter(isQuest),
    projects: uniqueById(arr(r.projects).map(normProject).filter(isProject)),
    tasks: uniqueById(arr(r.tasks).map(normTask).filter(isTask)),
    todos: uniqueById(arr(r.todos).map(normTodo).filter(isTodo)),
    focusSessions: uniqueById(arr(r.focusSessions).map(normSession).filter(isSession)),
    breaks: arr(r.breaks).filter(isBreak),
    focusRun: runOf(r.focusRun),
    settings: settingsOf(r.settings),
    customPacks,
    procedures: proceduresOf(r.procedures),
    degrees,
    customDegrees,
    testHistory: testHistoryOf(r.testHistory),
    recentStems: recentStemsOf(r.recentStems),
    ...setupDraftOf(r.setupDraft),
    ...withOpenTests(openTestsOf(r.openTests)),
  };
}

/** `openTests` only when there are some, so files without unfinished tests stay as they were. */
const withOpenTests = (openTests: TestSession[]): { openTests?: TestSession[] } => (openTests.length ? { openTests } : {});

/** Data with these unfinished tests in place of the old ones. */
function setOpenTests(d: AppData, openTests: TestSession[]): AppData {
  const { openTests: _old, ...rest } = d;
  return { ...rest, ...withOpenTests(openTests.slice(-MAX_OPEN_TESTS)) };
}

const SETUP_STEPS: OnboardingStep[] = ["pursue", "degree", "compare", "held", "studying", "courses", "progress", "review"];

/**
 * A saved getting-started draft, if it has the plan's shape (onboarding.ts reads these fields without checks). Pack ids
 * that no longer exist are harmless: onboarding only shows what the packs offer.
 */
function setupDraftOf(v: unknown): { setupDraft?: SetupDraft } {
  if (!obj(v) || !obj(v.plan)) return {};
  const p = v.plan;
  const strings = (x: unknown) => Array.isArray(x) && x.every((s) => typeof s === "string");
  const record = (x: unknown, ok: (y: unknown) => boolean) => obj(x) && !Array.isArray(x) && Object.values(x).every(ok);
  const str = (y: unknown) => typeof y === "string";
  const progress = (y: unknown) => obj(y) && record(y.domains, (n) => typeof n === "number") && record(y.topics, (n) => typeof n === "number")
    && str(y.score) && str(y.source) && str(y.scoreDate);
  const optional = (x: unknown, ok: (y: unknown) => boolean) => x === undefined || ok(x);
  const valid = strings(p.pursuing) && strings(p.studying) && record(p.earned, str) && record(p.examDates, str) && record(p.taking, str)
    && record(p.progress, progress) && record(p.ticked, strings)
    && optional(p.completed, strings) && optional(p.chapterOn, (x) => record(x, str)) && optional(p.paths, (x) => record(x, str))
    && optional(p.lessonsTicked, (x) => record(x, strings))
    && optional(p.lessonAt, (x) => record(x, (y) => obj(y) && str(y.id) && typeof y.step === "number"))
    && optional(p.degree, (x) => obj(x) && str(x.packId) && record(x.courses, obj))
    && optional(p.degreeCerts, (x) => record(x, str));
  if (!valid) return {};
  const step = SETUP_STEPS.includes(v.step as OnboardingStep) ? (v.step as OnboardingStep) : "pursue";
  const item = typeof v.item === "number" && Number.isInteger(v.item) && v.item >= 0 ? v.item : 0;
  return { setupDraft: { plan: p as unknown as OnboardingPlan, step, item } };
}

/**
 * The active tracks and the viewed one. A v2/v3 `activeTrackId` becomes the only active track and the one viewed.
 * Unknown or repeated ids are dropped; a viewed track that isn't active falls back to the first active one.
 */
function profileOf(p: Record<string, unknown>, earned: EarnedCert[], tracks: CertTrack[]): Profile {
  const known = (id: unknown): id is string => typeof id === "string" && tracks.some((t) => t.id === id);
  const ids = Array.isArray(p.activeTrackIds) ? p.activeTrackIds : [p.activeTrackId];
  const activeTrackIds = [...new Set(ids.filter(known))];
  const wanted = Array.isArray(p.activeTrackIds) ? p.viewTrackId : p.activeTrackId;
  const viewTrackId = typeof wanted === "string" && activeTrackIds.includes(wanted) ? wanted : activeTrackIds[0];
  return { earned, activeTrackIds, ...(viewTrackId ? { viewTrackId } : {}) };
}

/** The imported packs that still pass the import checks (so also: no bundled id, no id twice). */
function customPacksOf(v: unknown): Pack[] {
  const out: Pack[] = [];
  for (const raw of Array.isArray(v) ? v : []) {
    const { pack } = checkPack(raw, out);
    if (pack) out.push(pack);
  }
  return out;
}

/**
 * v1: SCOR becomes the active goal, nothing earned; ratings and quests move onto the SCOR track.
 * v1 had one track, so an entry or source naming no known track is re-homed onto it rather than orphaned.
 */
function migrateV1(r: Record<string, unknown>): AppData {
  const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const valid = uniqueById(arr(r.tracks).map(normTrack).filter((t) => isTrack(t)));
  const tracks = valid.length ? valid : [{ ...V1_TRACK }];
  const tid = tracks[0].id;
  const known = new Set(tracks.map((t) => t.id));
  const withTrack = (v: unknown) => (obj(v) ? { ...v, trackId: tid } : v);
  const homed = (v: unknown) => (obj(v) && !(typeof v.trackId === "string" && known.has(v.trackId)) ? { ...v, trackId: tid } : v);
  return {
    schemaVersion: 4,
    profile: { earned: [], activeTrackIds: [tid], viewTrackId: tid },
    tracks,
    entries: arr(r.entries).map(homed).filter(isEntry),
    confidence: arr(r.confidence).map(withTrack).filter(isConfidence),
    sources: Array.isArray(r.sources) ? r.sources.map(homed).filter(isSource) : V1_SOURCES.map((s) => ({ ...s, trackId: tid })),
    quests: arr(r.quests).map(withTrack).filter(isQuest),
    projects: [],
    tasks: [],
    todos: [],
    focusSessions: [],
    breaks: [],
    focusRun: { state: IDLE, prompt: [] },
    settings: settingsOf(r.settings),
    customPacks: [],
    procedures: [],
    degrees: [],
    customDegrees: [],
    testHistory: [],
    recentStems: {},
  };
}

/** Valid settings from any input: missing or bad values get the default, out-of-range numbers are clamped. */
function settingsOf(v: unknown): Settings {
  // v2 had one `aiModel`: it was the Anthropic one. `celebrateSteps` (procedure steps only) is now `celebrate`.
  const { aiModel, celebrateSteps, ...raw } = (obj(v) ? v : {}) as Partial<Settings> & { aiModel?: unknown; celebrateSteps?: unknown };
  const s: Settings = { ...DEFAULT_SETTINGS, ...raw };
  if (typeof s.lastTrackId !== "string") delete s.lastTrackId;
  if (typeof s.backgroundAnimation !== "boolean") s.backgroundAnimation = DEFAULT_SETTINGS.backgroundAnimation;
  if (typeof s.showTips !== "boolean") s.showTips = DEFAULT_SETTINGS.showTips;
  if (typeof s.checkUpdatesOnStart !== "boolean") s.checkUpdatesOnStart = DEFAULT_SETTINGS.checkUpdatesOnStart;
  if (typeof s.lastUpdateCheck !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s.lastUpdateCheck)) delete s.lastUpdateCheck;
  if (typeof raw.celebrate !== "boolean") s.celebrate = typeof celebrateSteps === "boolean" ? celebrateSteps : DEFAULT_SETTINGS.celebrate;
  if (!THEMES.includes(s.theme)) s.theme = DEFAULT_SETTINGS.theme;
  if (!WINDOW_FRAMES.includes(s.windowFrame)) s.windowFrame = DEFAULT_SETTINGS.windowFrame;
  if (!AI_PROVIDERS.includes(s.aiProvider)) s.aiProvider = DEFAULT_SETTINGS.aiProvider;
  s.focus = focusOf(raw.focus, DEFAULT_SETTINGS.focus);
  if (obj(v) && v.focusMusic === "mozart") s.focusMusic = "classical";
  if (!FOCUS_MUSIC.includes(s.focusMusic)) s.focusMusic = DEFAULT_SETTINGS.focusMusic;
  s.focusVolume = clampInt(raw.focusVolume, 0, 100, DEFAULT_SETTINGS.focusVolume);
  if (typeof s.musicFollowsTimer !== "boolean") s.musicFollowsTimer = DEFAULT_SETTINGS.musicFollowsTimer;
  s.spotifyPlaylists = [];
  for (const link of Array.isArray(raw.spotifyPlaylists) ? raw.spotifyPlaylists : []) {
    if (!obj(link) || !nonBlank(link.name)) continue;
    const url = playlistUrl(link.url);
    if (url && !s.spotifyPlaylists.some((p) => p.url === url)) {
      s.spotifyPlaylists.push({ name: link.name.trim().slice(0, 80), url });
    }
  }
  s.exercises = exercisesOf(raw.exercises);
  const models: Record<string, unknown> = obj(raw.aiModels) ? raw.aiModels : { anthropic: aiModel };
  s.aiModels = Object.fromEntries(
    AI_PROVIDERS.map((p) => [p, typeof models[p] === "string" && models[p] ? models[p] : DEFAULT_SETTINGS.aiModels[p]]),
  ) as Record<AiProvider, string>;
  s.quizTemplates = templatesOf(raw.quizTemplates);
  return s;
}

/** The user's own prompt templates: non-blank text only, cut to MAX_TEMPLATE. */
function templatesOf(v: unknown): Partial<Record<QuizTemplateKind, string>> {
  const t: Record<string, unknown> = obj(v) ? v : {};
  const out: Partial<Record<QuizTemplateKind, string>> = {};
  for (const k of ["cert", "course"] as const) if (nonBlank(t[k])) out[k] = (t[k] as string).slice(0, MAX_TEMPLATE);
  return out;
}

/** A whole number within [min, max], or the fallback when v isn't a number. */
const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

function focusOf(v: unknown, fallback: FocusSettings): FocusSettings {
  const f: Record<string, unknown> = obj(v) ? v : {};
  const n = (k: keyof FocusSettings) => clampInt(f[k], ...FOCUS_LIMITS[k], fallback[k]);
  return { focusMin: n("focusMin"), shortBreakMin: n("shortBreakMin"), longBreakMin: n("longBreakMin"), roundsPerLong: n("roundsPerLong") };
}

function exerciseOf(v: unknown, fallback: ExerciseSettings[Exercise]): ExerciseSettings[Exercise] {
  const e: Record<string, unknown> = obj(v) ? v : {};
  return { reps: clampInt(e.reps, 1, MAX_REPS, fallback.reps), enabled: typeof e.enabled === "boolean" ? e.enabled : fallback.enabled };
}

function exercisesOf(v: unknown): ExerciseSettings {
  const x: Record<string, unknown> = obj(v) ? v : {};
  return Object.fromEntries(EXERCISES.map((k) => [k, exerciseOf(x[k], DEFAULT_SETTINGS.exercises[k])])) as ExerciseSettings;
}

const nonBlank = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

/** A bad name or status must not cost the record (tasks and sessions point at it): repair the field. */
function normProject(v: unknown): unknown {
  if (!obj(v)) return v;
  return { ...v, name: nonBlank(v.name) ? v.name : "Untitled project", archived: v.archived === true };
}
function normTask(v: unknown): unknown {
  if (!obj(v)) return v;
  const { due, notes, ...rest } = v;
  return {
    ...rest,
    title: nonBlank(v.title) ? v.title : "Untitled task",
    status: TASK_STATUSES.includes(v.status as WorkTask["status"]) ? v.status : "todo",
    ...(typeof due === "string" && DAY_RE.test(due) ? { due } : {}),
    ...(typeof notes === "string" ? { notes } : {}),
  };
}
function normSession(v: unknown): unknown {
  if (!obj(v)) return v;
  const { trackId, subtopicId, taskId, entryId, ...rest } = v;
  const refs = Object.entries({ trackId, subtopicId, taskId, entryId }).filter(([, x]) => typeof x === "string");
  return { ...rest, ...Object.fromEntries(refs), completed: v.completed === true };
}
function isProject(v: unknown): v is Project {
  return obj(v) && typeof v.id === "string" && nonBlank(v.name) && typeof v.archived === "boolean";
}
/** A bad date is dropped, so the to-do itself survives. */
function normTodo(v: unknown): unknown {
  if (!obj(v)) return v;
  const { due, done, ...rest } = v;
  const day = (x: unknown) => typeof x === "string" && DAY_RE.test(x);
  return { ...rest, ...(day(due) ? { due } : {}), ...(day(done) ? { done } : {}) };
}
function isTodo(v: unknown): v is Todo {
  return obj(v) && typeof v.id === "string" && typeof v.title === "string" && nonBlank(v.title);
}
function isTask(v: unknown): v is WorkTask {
  return obj(v) && typeof v.id === "string" && typeof v.projectId === "string" && nonBlank(v.title) &&
    TASK_STATUSES.includes(v.status as WorkTask["status"]);
}
function isSession(v: unknown): v is FocusSession {
  return obj(v) && typeof v.id === "string" && validTime(v.start) && validTime(v.end) && FOCUS_KINDS.includes(v.kind as FocusSession["kind"]);
}
function isBreak(v: unknown): v is BreakEvent {
  return obj(v) && validTime(v.at) && BREAK_KINDS.includes(v.exercise as BreakEvent["exercise"]) &&
    typeof v.reps === "number" && Number.isFinite(v.reps) && v.reps >= 0 && (v.result === "done" || v.result === "skipped");
}

/** The saved timer. A malformed round becomes idle (keeping the round count when it is readable). */
function runOf(v: unknown): FocusRun {
  const r: Record<string, unknown> = obj(v) ? v : {};
  const prompt = (Array.isArray(r.prompt) ? r.prompt : []).filter(
    (p): p is FocusRun["prompt"][number] => obj(p) && BREAK_KINDS.includes(p.exercise as BreakEvent["exercise"]) &&
      typeof p.reps === "number" && Number.isFinite(p.reps) && p.reps >= 0,
  ).map((p) => ({ exercise: p.exercise, reps: p.reps }));
  return { state: roundOf(r.state), prompt };
}
function roundOf(v: unknown): RoundState {
  if (!obj(v)) return IDLE;
  const done = Number.isInteger(v.done) && (v.done as number) >= 0 ? (v.done as number) : 0;
  const paused = v.pausedAt === undefined || validTime(v.pausedAt);
  const pausedAt = typeof v.pausedAt === "string" ? { pausedAt: v.pausedAt } : {};
  if (paused && validTime(v.endsAt)) {
    const endsAt = v.endsAt as string;
    if (v.phase === "focus" && typeof v.id === "string" && isTarget(v.target) && validTime(v.startedAt)) {
      return { phase: "focus", done, id: v.id, target: v.target, startedAt: v.startedAt as string, endsAt, ...pausedAt };
    }
    if (v.phase === "break" && typeof v.long === "boolean") return { phase: "break", done, long: v.long, endsAt, ...pausedAt };
  }
  return { phase: "idle", done };
}
function isTarget(v: unknown): v is FocusTarget {
  if (!obj(v)) return false;
  if (v.kind === "free") return true;
  if (v.kind === "work") return typeof v.taskId === "string";
  return v.kind === "study" && typeof v.trackId === "string" && typeof v.subtopicId === "string";
}

function uniqueBy<T>(xs: T[], key: (x: T) => string): T[] {
  const seen = new Set<string>();
  return xs.filter((x) => !seen.has(key(x)) && !!seen.add(key(x)));
}
const uniqueById = <T extends { id: string }>(xs: T[]) => uniqueBy(xs, (x) => x.id);

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
const validTime = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const strArray = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A bad exam date, missing target or bad chapter tick must not cost the whole track (and hide its history):
 * drop or default the field. Chapter ticks keep only text ids with a valid day; lesson ticks only those with a valid
 * day (`live` kept only when true); the lesson in progress only with a whole step of 1 or more.
 */
function normTrack(v: unknown): unknown {
  if (!obj(v)) return v;
  const { examDate, targetConfidence, chaptersDone, lessonsDone, lessonAt, readinessCheck, ...rest } = v;
  const ticks = obj(chaptersDone) && !Array.isArray(chaptersDone)
    ? { chaptersDone: Object.fromEntries(Object.entries(chaptersDone).filter(([, d]) => typeof d === "string" && DAY_RE.test(d))) }
    : {};
  const lessons = obj(lessonsDone) && !Array.isArray(lessonsDone)
    ? {
      lessonsDone: Object.fromEntries(Object.entries(lessonsDone).flatMap(([id, t]) =>
        obj(t) && typeof t.on === "string" && DAY_RE.test(t.on) ? [[id, t.live === true ? { on: t.on, live: true } : { on: t.on }]] : [])),
    }
    : {};
  const at = obj(lessonAt) && typeof lessonAt.id === "string" && Number.isInteger(lessonAt.step) && (lessonAt.step as number) >= 1
    ? { lessonAt: { id: lessonAt.id, step: lessonAt.step as number } }
    : {};
  return {
    ...rest,
    targetConfidence: typeof targetConfidence === "number" && Number.isFinite(targetConfidence) ? targetConfidence : DEFAULT_TARGET,
    ...(typeof examDate === "string" && DAY_RE.test(examDate) ? { examDate } : {}),
    ...ticks,
    ...lessons,
    ...at,
    ...(isCheck(readinessCheck) ? { readinessCheck: readinessCheck } : {}),
  };
}
/** A stored readiness check: percentages, and an offset within the readiness limit. */
function isCheck(v: unknown): v is ReadinessCheck {
  const pct = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 100;
  return obj(v) && typeof v.entryId === "string" && validTime(v.at) && pct(v.predicted) && pct(v.actual) &&
    typeof v.offset === "number" && Number.isFinite(v.offset) && Math.abs(v.offset) <= MAX_OFFSET;
}
function isTrack(v: unknown, custom: Pack[] = []): v is CertTrack {
  return obj(v) && typeof v.id === "string" && knownPack(v.packId, custom) &&
    typeof v.targetConfidence === "number" && (v.examDate === undefined || (typeof v.examDate === "string" && DAY_RE.test(v.examDate)));
}
function isEntry(v: unknown): v is LogEntry {
  return obj(v) && typeof v.id === "string" && validTime(v.at) && typeof v.trackId === "string" &&
    ENTRY_TYPES.includes(v.type as EntryType) && typeof v.minutes === "number" && v.minutes >= 0 && strArray(v.subtopicIds);
}
const knownPack = (id: unknown, custom: Pack[]) => typeof id === "string" && !!findPack(id, custom);
/** A known cert pack: courses are never "earned" (finishing every chapter is their trophy). */
const knownCert = (id: unknown, custom: Pack[]) => {
  const p = typeof id === "string" ? findPack(id, custom) : undefined;
  return !!p && isCertPack(p);
};
const knownCourse = (id: unknown, custom: Pack[]): CoursePack | undefined => {
  const p = typeof id === "string" ? findPack(id, custom) : undefined;
  return p && isCoursePack(p) ? p : undefined;
};
/**
 * Renewals and CE credits are repaired, never a reason to drop the earned cert: bad days and credits are dropped,
 * renewal days sorted and deduplicated.
 */
function normEarned(v: unknown): unknown {
  if (!obj(v)) return v;
  const { renewals, ce, ...rest } = v;
  const days = Array.isArray(renewals) ? [...new Set(renewals.filter(isDay))].sort() : [];
  const credits = Array.isArray(ce) ? ce.filter(isCeCredit).map(({ on, credits: n, note }) => ({ on, credits: n, ...(typeof note === "string" && note.trim() ? { note } : {}) })) : [];
  return { ...rest, ...(days.length ? { renewals: days } : {}), ...(credits.length ? { ce: credits } : {}) };
}
const isDay = (v: unknown): v is Day => typeof v === "string" && DAY_RE.test(v);
function isCeCredit(v: unknown): v is CeCredit {
  return obj(v) && isDay(v.on) && typeof v.credits === "number" && Number.isFinite(v.credits) && v.credits > 0 && v.credits <= MAX_CE_CREDITS;
}
/** Most CE credits one entry may log (Cisco's largest single activity, a CCIE lab, grants 120). */
export const MAX_CE_CREDITS = 999;
function isEarned(v: unknown, custom: Pack[] = []): v is EarnedCert {
  return obj(v) && knownCert(v.packId, custom) && (v.on === undefined || (typeof v.on === "string" && DAY_RE.test(v.on)));
}
function isConfidence(v: unknown): v is ConfidenceEvent {
  return obj(v) && validTime(v.at) && typeof v.trackId === "string" && typeof v.subtopicId === "string" && Number.isInteger(v.value) && (v.value as number) >= 0 && (v.value as number) <= 5;
}
function isSource(v: unknown): v is Source {
  return obj(v) && typeof v.id === "string" && typeof v.trackId === "string" && typeof v.name === "string" && typeof v.kind === "string" &&
    (v.sections === undefined || (Array.isArray(v.sections) && v.sections.every((s) => obj(s) && typeof s.id === "string" && strArray(s.subtopicIds))));
}
function isQuest(v: unknown): v is Quest {
  return obj(v) && typeof v.id === "string" && typeof v.trackId === "string" && typeof v.day === "string" && DAY_RE.test(v.day) && typeof v.kind === "string";
}

export type Action =
  | { t: "addEntry"; e: LogEntry }
  | { t: "editEntry"; e: LogEntry }
  | { t: "deleteEntry"; id: string }
  | { t: "addEntries"; es: LogEntry[] }
  | { t: "setConfidence"; ev: ConfidenceEvent }
  | { t: "upsertSource"; s: Source }
  | { t: "deleteSource"; id: string }
  | { t: "setTrack"; track: CertTrack }
  | { t: "setSettings"; s: Partial<Settings> }
  /** Today's quests: without `trackId`, the day planned over the active tracks (`planDay`: a cert near its exam takes them all); with it, three for that track. */
  | { t: "ensureQuests"; today: Day; trackId?: string }
  | { t: "setEarned"; packId: string; earned: boolean; on?: Day }
  /** An earned cert was renewed on a day (a retaken exam, a renewal course). Pays no XP. */
  | { t: "markRenewed"; packId: string; on: Day }
  | { t: "removeRenewal"; packId: string; on: Day }
  /** CE credits toward renewing an earned cert. Pays no XP. */
  | { t: "logCe"; packId: string; credit: CeCredit }
  /** Removes the logged CE credit at `index` of the cert's list. */
  | { t: "deleteCe"; packId: string; index: number }
  /** Study this pack: its track (made once) replaces the viewed track among the active ones and is viewed. */
  | { t: "setActiveGoal"; packId: string; examDate?: Day }
  /** A cert (the viewed one without `trackId`) becomes earned and stops being active. */
  | { t: "markGoalPassed"; on: Day; trackId?: string }
  /**
   * Study a cert beside the active tracks: its track (made once) joins them at the end. The viewed one stays.
   * `examDate` sets the track's exam day.
   */
  | { t: "startCert"; packId: string; examDate?: Day }
  /** Make a course's track (once) and add it to the active tracks; chapters up to `doneUpTo` are ticked on `on`. */
  | { t: "startCourse"; packId: string; doneUpTo?: string; on: Day }
  /**
   * Start a path on `packId` (default: its first unfinished course). Earlier courses in the path get a track with
   * every chapter ticked on `on` (so their trophies); the chosen one starts as `startCourse` does.
   */
  | { t: "startPath"; pathId: string; packId?: string; doneUpTo?: string; on: Day }
  /** A course already completed: its track gets every chapter ticked on `on` (no XP) and doesn't join the active ones. */
  | { t: "finishCourse"; packId: string; on: Day }
  /** Tick or untick one chapter of a course track. Ticking pays no XP. */
  | { t: "tickChapter"; trackId: string; chapterId: string; done: boolean; on: Day }
  /**
   * Tick or untick one lesson of a course track (`courses.ts` `tickLesson`). `live`: ticked while studying, so it pays
   * XP; onboarding's ticks leave it out.
   */
  | { t: "tickLesson"; trackId: string; lessonId: string; done: boolean; on: Day; live?: boolean }
  /** The step reached in the lesson in progress; 0 clears it. */
  | { t: "setLessonStep"; trackId: string; lessonId: string; step: number }
  /** The active tracks in the user's order; unknown ids are dropped. */
  | { t: "setActiveTracks"; ids: string[] }
  /** Which active track Blueprint, Sources and History show. */
  | { t: "viewTrack"; trackId: string }
  | { t: "addSourceFromSuggestion"; trackId: string; name: string }
  | { t: "upsertProject"; p: Project }
  | { t: "upsertTask"; task: WorkTask }
  | { t: "upsertTodo"; todo: Todo }
  | { t: "deleteTodo"; id: string }
  | { t: "addFocusSession"; session: FocusSession }
  | { t: "addBreak"; b: BreakEvent }
  | { t: "setFocus"; focus: Partial<FocusSettings> }
  | { t: "setExercise"; exercise: Exercise; reps?: number; enabled?: boolean }
  | { t: "setAiModel"; provider: AiProvider; model: string }
  /** Run the focus timer (core/focus.ts `runCommand`). `focus` overrides the saved timer lengths (dev test rounds). */
  | { t: "focusTimer"; cmd: FocusCommand; now: string; focus?: FocusSettings }
  /** Did it / Skip on the break prompt. */
  | { t: "answerPrompt"; result: "done" | "skipped"; at: string }
  /** An imported cert pack or custom course; ignored unless it passes `checkPack`. */
  | { t: "addPack"; pack: Pack }
  /**
   * Replace a custom course with an edited one of the same id (`buildCustomCourse`); ignored unless it passes
   * `checkPack`. Ticks of chapters the course no longer has are dropped.
   */
  | { t: "updateCourse"; pack: CoursePack }
  /** Delete a custom pack; ignored while a track or trophy uses it (`packDeleteBlock`). */
  | { t: "deletePack"; id: string }
  /**
   * Pursue a degree program: its track (made once, nothing pre-filled) becomes the pursued degree. `courses` sets
   * those courses' states (onboarding's ticks).
   */
  | { t: "startDegree"; packId: string; courses?: Record<string, DegreeCourseState>; targetDate?: Day }
  /** One degree course's state; null sets it back to not started. Never marks a cert earned (the UI offers that). */
  | { t: "setDegreeCourse"; trackId: string; code: string; state: DegreeCourseState | null }
  | { t: "upsertDegreeTerm"; trackId: string; term: DegreeTerm }
  | { t: "deleteDegreeTerm"; trackId: string; termId: string }
  /** The target graduation day (on-time pace); undefined clears it. */
  | { t: "setDegreeTarget"; trackId: string; targetDate?: Day }
  /** Switch programs: courses that carry over move to the new program's track, the old track is kept. */
  | { t: "switchDegree"; fromTrackId: string; packId: string }
  /** Pursue another kept degree track, or none. */
  | { t: "setActiveDegree"; trackId?: string }
  /** A custom degree program (`buildCustomDegree`); ignored unless it passes `validatePack` with a free id. */
  | { t: "addDegreePack"; pack: DegreePack }
  | { t: "addProcedure"; procedure: Procedure }
  | { t: "addProcedureFolder"; files: Procedure[] }
  | { t: "deleteProcedureFolder"; path: string }
  | { t: "toggleProcedureView"; id: string }
  | { t: "renameProcedure"; id: string; name: string }
  | { t: "deleteProcedure"; id: string }
  | { t: "checkStep"; id: string; index: number; checked: boolean; at: string }
  | { t: "resetProcedure"; id: string }
  /**
   * A submitted practice test: its quiz entries (`quizEntries`, one per topic) are logged, the session is kept for
   * History's review (the newest MAX_TEST_HISTORY) and its stems join the track's recent stems.
   */
  | { t: "finishTest"; session: TestSession; entries: LogEntry[] }
  /** Keep getting started's choices so far; null drops them ("Start studying" does). */
  | { t: "saveSetupDraft"; draft: SetupDraft | null }
  /** Keep an unfinished practice test as it stands (newest last), so it can be resumed. Ignored once submitted. */
  | { t: "saveOpenTest"; session: TestSession }
  /** Drop an unfinished practice test ("Discard test"). */
  | { t: "discardOpenTest"; id: string }
  | { t: "replaceAll"; data: AppData };

export function reducer(d: AppData, a: Action): AppData {
  switch (a.t) {
    case "addEntry": {
      const next = {
        ...d,
        entries: [...d.entries, a.e],
        settings: { ...d.settings, lastEntryType: a.e.type, lastMinutes: a.e.minutes, lastTrackId: a.e.trackId },
      };
      return a.e.type === "practice-exam" ? recheck(next, a.e.trackId) : next;
    }
    case "editEntry": {
      // An edit never moves a session to another cert: it keeps the track it was logged on.
      const old = d.entries.find((e) => e.id === a.e.id);
      const next = { ...d, entries: d.entries.map((e) => (e.id === a.e.id ? { ...a.e, trackId: e.trackId } : e)) };
      return old && (old.type === "practice-exam" || a.e.type === "practice-exam") ? recheck(next, old.trackId) : next;
    }
    case "deleteEntry": {
      const old = d.entries.find((e) => e.id === a.id);
      const next = { ...d, entries: d.entries.filter((e) => e.id !== a.id) };
      return old?.type === "practice-exam" ? recheck(next, old.trackId) : next;
    }
    case "addEntries": {
      const ids = new Set(a.es.map((e) => e.id));
      return { ...d, entries: [...d.entries.filter((e) => !ids.has(e.id)), ...a.es] };
    }
    case "setConfidence":
      return { ...d, confidence: [...d.confidence, a.ev] };
    case "upsertSource": {
      const exists = d.sources.some((s) => s.id === a.s.id);
      return { ...d, sources: exists ? d.sources.map((s) => (s.id === a.s.id ? a.s : s)) : [...d.sources, a.s] };
    }
    case "deleteSource":
      return { ...d, sources: d.sources.filter((s) => s.id !== a.id) };
    case "setTrack": {
      const exists = d.tracks.some((t) => t.id === a.track.id);
      return { ...d, tracks: exists ? d.tracks.map((t) => (t.id === a.track.id ? a.track : t)) : [...d.tracks, a.track] };
    }
    case "setSettings":
      return { ...d, settings: settingsOf({ ...d.settings, ...a.s }) };
    case "ensureQuests": {
      if (a.trackId === undefined) {
        const quests = planDay(d, a.today);
        return quests === d.quests ? d : { ...d, quests };
      }
      const track = d.tracks.find((t) => t.id === a.trackId);
      if (!track || d.quests.some((q) => q.day === a.today && q.trackId === track.id)) return d;
      return { ...d, quests: [...d.quests, ...generateQuests(d, loadPack(track.packId, d.customPacks), track, a.today)] };
    }
    case "setEarned": {
      if (!knownCert(a.packId, d.customPacks)) return d;
      // A new earned day keeps the cert's renewals and CE credits.
      const had = d.profile.earned.find((e) => e.packId === a.packId);
      const rest = d.profile.earned.filter((e) => e.packId !== a.packId);
      const { on: _on, ...kept } = had ?? { packId: a.packId };
      const earned = a.earned ? [...rest, { ...kept, packId: a.packId, ...(a.on ? { on: a.on } : {}) }] : rest;
      return { ...d, profile: { ...d.profile, earned } };
    }
    case "markRenewed":
      if (!isDay(a.on)) return d;
      return withEarned(d, a.packId, (e) => ({ ...e, renewals: [...new Set([...(e.renewals ?? []), a.on])].sort() }));
    case "removeRenewal":
      return withEarned(d, a.packId, ({ renewals, ...e }) => {
        const left = (renewals ?? []).filter((x) => x !== a.on);
        return left.length ? { ...e, renewals: left } : e;
      });
    case "logCe":
      if (!isCeCredit(a.credit)) return d;
      return withEarned(d, a.packId, (e) => ({ ...e, ce: [...(e.ce ?? []), a.credit] }));
    case "deleteCe":
      return withEarned(d, a.packId, ({ ce, ...e }) => {
        const left = (ce ?? []).filter((_, i) => i !== a.index);
        return left.length ? { ...e, ce: left } : e;
      });
    case "setActiveGoal": {
      if (!knownPack(a.packId, d.customPacks)) return d;
      let track = d.tracks.find((t) => t.packId === a.packId);
      let tracks = d.tracks;
      if (!track) {
        track = { id: freeTrackId(d, a.packId), packId: a.packId, targetConfidence: DEFAULT_TARGET };
        tracks = [...tracks, track];
      }
      if (a.examDate) {
        const updated: CertTrack = { ...track, examDate: a.examDate };
        tracks = tracks.map((t) => (t.id === updated.id ? updated : t));
        track = updated;
      }
      // With one active track this switches goals, as before; the new track takes the viewed one's place.
      const ids = d.profile.activeTrackIds ?? [];
      const viewed = d.profile.viewTrackId;
      const activeTrackIds = ids.includes(track.id) ? ids
        : viewed !== undefined && ids.includes(viewed) ? ids.map((id) => (id === viewed ? track!.id : id))
        : [...ids, track.id];
      return { ...d, tracks, profile: { ...d.profile, activeTrackIds, viewTrackId: track.id } };
    }
    case "markGoalPassed": {
      // The cert becomes an earned cert and stops being active; with no other active track the app
      // offers what's next. The track and all its history stay.
      const track = a.trackId === undefined ? activeTrack(d) : d.tracks.find((t) => t.id === a.trackId);
      if (!track || !knownCert(track.packId, d.customPacks)) return d;
      // Passing a cert already earned (with a day) renews it: the first earned day stays.
      const had = d.profile.earned.find((e) => e.packId === track.packId);
      const rest = d.profile.earned.filter((e) => e.packId !== track.packId);
      const passed: EarnedCert = had?.on && had.on < a.on
        ? { ...had, renewals: [...new Set([...(had.renewals ?? []), a.on])].sort() }
        : { ...had, packId: track.packId, on: a.on };
      return { ...d, profile: withActive({ ...d.profile, earned: [...rest, passed] }, (d.profile.activeTrackIds ?? []).filter((id) => id !== track.id)) };
    }
    case "startCert": {
      if (!knownCert(a.packId, d.customPacks)) return d;
      const found = d.tracks.find((t) => t.packId === a.packId);
      const made = found ?? { id: freeTrackId(d, a.packId), packId: a.packId, targetConfidence: DEFAULT_TARGET };
      const track: CertTrack = a.examDate ? { ...made, examDate: a.examDate } : made;
      const ids = d.profile.activeTrackIds ?? [];
      return {
        ...d,
        tracks: found ? d.tracks.map((t) => (t.id === track.id ? track : t)) : [...d.tracks, track],
        profile: withActive(d.profile, ids.includes(track.id) ? ids : [...ids, track.id]),
      };
    }
    case "startCourse":
      return startCourse(d, a.packId, a.doneUpTo, a.on);
    case "startPath": {
      const courses = pathCourses(a.pathId, listPacks(d.customPacks));
      const current = a.packId === undefined ? firstUnfinishedInPath(d, a.pathId) : courses.find((p) => p.id === a.packId);
      if (!current) return d;
      let next = d;
      const at = pathOrder(current, a.pathId)!;
      for (const earlier of courses.filter((p) => pathOrder(p, a.pathId)! < at)) {
        next = finishCourse(next, earlier, a.on);
      }
      return startCourse(next, current.id, a.doneUpTo, a.on);
    }
    case "finishCourse": {
      const pack = knownCourse(a.packId, d.customPacks);
      return pack ? finishCourse(d, pack, a.on) : d;
    }
    case "tickChapter": {
      return withCourseTrack(d, a.trackId, (pack, track) => tickChapter(pack, track, a.chapterId, a.done, a.on));
    }
    case "tickLesson":
      return withCourseTrack(d, a.trackId, (pack, track) => tickLesson(pack, track, a.lessonId, a.done, a.on, a.live === true));
    case "setLessonStep":
      return withCourseTrack(d, a.trackId, (pack, track) => setLessonStep(pack, track, a.lessonId, a.step));
    case "setActiveTracks":
      return { ...d, profile: withActive(d.profile, [...new Set(a.ids)].filter((id) => d.tracks.some((t) => t.id === id))) };
    case "viewTrack":
      if (!(d.profile.activeTrackIds ?? []).includes(a.trackId)) return d;
      return { ...d, profile: { ...d.profile, viewTrackId: a.trackId } };
    case "addSourceFromSuggestion": {
      const track = d.tracks.find((t) => t.id === a.trackId);
      const sug = track && loadPack(track.packId, d.customPacks).suggestedSources?.find((s) => s.name === a.name);
      if (!track || !sug) return d;
      if (d.sources.some((s) => s.trackId === track.id && s.name === sug.name)) return d;
      const id = `${track.id}-${sug.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
      const s: Source = { id, trackId: track.id, kind: sug.kind, name: sug.name, url: sug.url, ...(sug.kind === "practice-exam" ? {} : { sections: [] }) };
      return { ...d, sources: [...d.sources, s] };
    }
    case "upsertProject":
      return nonBlank(a.p.name) ? { ...d, projects: upsert(d.projects, a.p) } : d;
    case "upsertTask":
      if (!nonBlank(a.task.title) || !d.projects.some((p) => p.id === a.task.projectId)) return d;
      return { ...d, tasks: upsert(d.tasks, a.task) };
    case "upsertTodo":
      return nonBlank(a.todo.title) ? { ...d, todos: upsert(d.todos, a.todo) } : d;
    case "deleteTodo":
      return { ...d, todos: d.todos.filter((x) => x.id !== a.id) };
    case "addFocusSession":
      // Records the round only. A study round's XP comes from its log entry (addEntry).
      return isSession(a.session) ? { ...d, focusSessions: upsert(d.focusSessions, a.session) } : d;
    case "addBreak":
      return isBreak(a.b) ? { ...d, breaks: [...d.breaks, a.b] } : d;
    case "setFocus":
      return { ...d, settings: { ...d.settings, focus: focusOf({ ...d.settings.focus, ...a.focus }, d.settings.focus) } };
    case "setExercise": {
      const old = d.settings.exercises[a.exercise];
      const next = exerciseOf({ reps: a.reps ?? old.reps, enabled: a.enabled ?? old.enabled }, old);
      return { ...d, settings: { ...d.settings, exercises: { ...d.settings.exercises, [a.exercise]: next } } };
    }
    case "setAiModel":
      return { ...d, settings: { ...d.settings, aiModels: { ...d.settings.aiModels, [a.provider]: a.model.trim() } } };
    case "focusTimer":
      return runCommand(d, a.cmd, a.now, a.focus ? { ...d.settings, focus: a.focus } : d.settings);
    case "answerPrompt":
      return answerPrompt(d, a.result, a.at);
    case "addPack": {
      const { pack } = checkPack(a.pack, d.customPacks);
      return pack ? { ...d, customPacks: [...d.customPacks, pack] } : d;
    }
    case "updateCourse":
      return updateCourse(d, a.pack);
    case "deletePack":
      if (packDeleteBlock(d, a.id) || !d.customPacks.some((p) => p.id === a.id)) return d;
      return { ...d, customPacks: d.customPacks.filter((p) => p.id !== a.id) };
    case "startDegree":
      return startDegree(d, a.packId, a.courses, a.targetDate);
    case "setDegreeCourse":
      return setCourseState(d, a.trackId, a.code, a.state);
    case "upsertDegreeTerm":
      return upsertTerm(d, a.trackId, a.term);
    case "deleteDegreeTerm":
      return deleteTerm(d, a.trackId, a.termId);
    case "setDegreeTarget":
      return setTargetDate(d, a.trackId, a.targetDate);
    case "switchDegree":
      return switchDegree(d, a.fromTrackId, a.packId);
    case "setActiveDegree":
      return setActiveDegree(d, a.trackId);
    case "addDegreePack":
      if (degreeErrors(a.pack).length || isBundledDegree(a.pack.id) || d.customDegrees.some((p) => p.id === a.pack.id)) return d;
      return { ...d, customDegrees: [...d.customDegrees, cleanDegree(a.pack)] };
    case "addProcedure":
      return a.procedure.steps.length ? { ...d, procedures: upsert(d.procedures, a.procedure) } : d;
    case "addProcedureFolder": {
      // Re-import adds missing files only. Never overwrite a run, even if two imports overlap.
      const paths = new Set(d.procedures.map((p) => p.path));
      const added = a.files.filter((p) => {
        if (!p.path || paths.has(p.path)) return false;
        paths.add(p.path);
        return true;
      });
      return added.length ? { ...d, procedures: [...d.procedures, ...added] } : d;
    }
    case "deleteProcedureFolder":
      return { ...d, procedures: d.procedures.filter((p) => !p.path?.startsWith(`${a.path}/`)) };
    case "toggleProcedureView":
      return withProcedure(d, a.id, (p) => {
        if (!p.path || !p.steps.length) return p;
        const { asNote, ...rest } = p;
        return asNote ? rest : { ...p, asNote: true };
      });
    case "renameProcedure":
      return nonBlank(a.name) ? withProcedure(d, a.id, (p) => ({ ...p, name: a.name.trim() })) : d;
    case "deleteProcedure":
      return { ...d, procedures: d.procedures.filter((p) => p.id !== a.id) };
    case "checkStep":
      return withProcedure(d, a.id, (p) => setStep(p, a.index, a.checked, a.at));
    case "resetProcedure":
      return withProcedure(d, a.id, resetRun);
    case "finishTest": {
      if (!a.session.submittedAt || d.testHistory.some((s) => s.id === a.session.id)) return d;
      const session = { ...a.session, entryIds: a.entries.map((e) => e.id) };
      const last = a.entries[a.entries.length - 1];
      return {
        ...setOpenTests(d, (d.openTests ?? []).filter((x) => x.id !== a.session.id)),
        entries: [...d.entries, ...a.entries],
        testHistory: [...d.testHistory, session].slice(-MAX_TEST_HISTORY),
        recentStems: { ...d.recentStems, [a.session.trackId]: addStems(d.recentStems[a.session.trackId] ?? [], a.session) },
        settings: last ? { ...d.settings, lastTrackId: last.trackId } : d.settings,
      };
    }
    case "saveOpenTest": {
      const s = a.session;
      if (s.submittedAt || d.testHistory.some((x) => x.id === s.id)) return d;
      return setOpenTests(d, [...(d.openTests ?? []).filter((x) => x.id !== s.id), s]);
    }
    case "discardOpenTest":
      return d.openTests?.some((x) => x.id === a.id) ? setOpenTests(d, d.openTests.filter((x) => x.id !== a.id)) : d;
    case "saveSetupDraft": {
      const { setupDraft: _old, ...rest } = d;
      return a.draft ? { ...rest, setupDraft: a.draft } : rest;
    }
    case "replaceAll":
      return a.data;
  }
}

/**
 * Rewrite a cert track's readiness check from its latest scored practice exam (core/readiness.ts), after a practice
 * exam is logged, edited or deleted. No scored exam left: the check is removed.
 */
function recheck(d: AppData, trackId: string): AppData {
  const track = d.tracks.find((t) => t.id === trackId);
  const pack = track && findPack(track.packId, d.customPacks);
  if (!track || !pack || !isCertPack(pack)) return d;
  const check = latestCheck(d, pack, track);
  const { readinessCheck: _old, ...rest } = track;
  const updated: CertTrack = check ? { ...rest, readinessCheck: check } : rest;
  return { ...d, tracks: d.tracks.map((t) => (t.id === trackId ? updated : t)) };
}

function updateCourse(d: AppData, next: CoursePack): AppData {
  if (!d.customPacks.some((p) => p.id === next.id && isCoursePack(p))) return d;
  const { pack } = checkPack(next, d.customPacks.filter((p) => p.id !== next.id));
  if (!pack || !isCoursePack(pack)) return d;
  const chapters = new Set(pack.subtopics.map((s) => s.id));
  return {
    ...d,
    customPacks: d.customPacks.map((p) => (p.id === pack.id ? pack : p)),
    tracks: d.tracks.map((t) => (t.packId === pack.id && t.chaptersDone
      ? { ...t, chaptersDone: Object.fromEntries(Object.entries(t.chaptersDone).filter(([id]) => chapters.has(id))) }
      : t)),
  };
}

/** Changes one course track in place; an unknown track, a cert track or no change leaves the data as it is. */
function withCourseTrack(d: AppData, trackId: string, change: (pack: CoursePack, track: CertTrack) => CertTrack): AppData {
  const track = d.tracks.find((t) => t.id === trackId);
  const pack = track && knownCourse(track.packId, d.customPacks);
  if (!track || !pack) return d;
  const next = change(pack, track);
  return next === track ? d : { ...d, tracks: d.tracks.map((t) => (t.id === track.id ? next : t)) };
}

function withProcedure(d: AppData, id: string, change: (p: Procedure) => Procedure): AppData {
  return { ...d, procedures: d.procedures.map((p) => (p.id === id ? change(p) : p)) };
}

/** Replace the item with the same id, or append it. */
/** Changes one earned cert in place; an unknown one leaves the data as it is. */
function withEarned(d: AppData, packId: string, change: (e: EarnedCert) => EarnedCert): AppData {
  if (!d.profile.earned.some((e) => e.packId === packId)) return d;
  return { ...d, profile: { ...d.profile, earned: d.profile.earned.map((e) => (e.packId === packId ? change(e) : e)) } };
}

function upsert<T extends { id: string }>(xs: T[], x: T): T[] {
  return xs.some((o) => o.id === x.id) ? xs.map((o) => (o.id === x.id ? x : o)) : [...xs, x];
}

/** New active tracks: the viewed one stays if still active, else the first active one is viewed. */
function withActive(p: Profile, activeTrackIds: string[]): Profile {
  const { viewTrackId: was, ...rest } = p;
  const viewTrackId = was !== undefined && activeTrackIds.includes(was) ? was : activeTrackIds[0];
  return { ...rest, activeTrackIds, ...(viewTrackId !== undefined ? { viewTrackId } : {}) };
}

/** The course's track, made (with no ticks) when there is none yet. */
function courseTrack(d: AppData, pack: CoursePack): { data: AppData; track: CertTrack } {
  const found = d.tracks.find((t) => t.packId === pack.id);
  if (found) return { data: d, track: found };
  const track: CertTrack = { id: freeTrackId(d, pack.id), packId: pack.id, targetConfidence: DEFAULT_TARGET, chaptersDone: {} };
  return { data: { ...d, tracks: [...d.tracks, track] }, track };
}

/** Every chapter of a course ticked on its track (made if missing). Earlier ticks keep their day. */
function finishCourse(d: AppData, pack: CoursePack, on: Day): AppData {
  const { data, track } = courseTrack(d, pack);
  const finished = { ...track, chaptersDone: ticksUpTo(pack, track.chaptersDone, pack.subtopics[pack.subtopics.length - 1]?.id, on) };
  return { ...data, tracks: data.tracks.map((t) => (t.id === track.id ? finished : t)) };
}

/** Start (or pick up) a course: "Done up to" ticks, no log entries, no XP; it joins the active tracks at the end. */
function startCourse(d: AppData, packId: string, doneUpTo: string | undefined, on: Day): AppData {
  const pack = knownCourse(packId, d.customPacks);
  if (!pack) return d;
  const { data, track } = courseTrack(d, pack);
  const updated = { ...track, chaptersDone: ticksUpTo(pack, track.chaptersDone, doneUpTo, on) };
  const ids = data.profile.activeTrackIds ?? [];
  return {
    ...data,
    tracks: data.tracks.map((t) => (t.id === track.id ? updated : t)),
    profile: withActive(data.profile, ids.includes(track.id) ? ids : [...ids, track.id]),
  };
}

/** A new track id: the pack id, suffixed if a hand-edited file already uses it. */
function freeTrackId(d: AppData, packId: string): string {
  let id = packId;
  for (let n = 2; d.tracks.some((t) => t.id === id); n++) id = `${packId}-${n}`;
  return id;
}
