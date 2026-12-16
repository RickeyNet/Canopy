/** Core data types. Pure data: no Tauri or React imports anywhere in src/core. */

import type { OnboardingPlan, OnboardingStep } from "./onboarding";

/** Local calendar day, "YYYY-MM-DD". */
export type Day = string;

export type Vendor = "CompTIA" | "Cisco" | "AWS" | "Microsoft" | "Palo Alto Networks" | "HPE Aruba Networking" | "Hack The Box";
export const VENDORS: Vendor[] = ["CompTIA", "Cisco", "AWS", "Microsoft", "Palo Alto Networks", "HPE Aruba Networking", "Hack The Box"];
export type CertLevel = "foundational" | "associate" | "professional" | "specialty";
export const CERT_LEVELS: CertLevel[] = ["foundational", "associate", "professional", "specialty"];

/** A study source a pack suggests for one-click add. */
export interface SuggestedSource {
  name: string;
  kind: SourceKind;
  url: string;
}

/** What a pack is for: a cert's exam blueprint, or a coding course's chapter list. Missing means "cert". */
export type PackKind = "cert" | "course";
export const PACK_KINDS: PackKind[] = ["cert", "course"];

/** Where a course is taken. "Custom" is any other place (the user's own chapter list). */
export type CoursePlatform = "boot.dev" | "freeCodeCamp" | "Mimo" | "CBT Nuggets" | "Custom";
export const COURSE_PLATFORMS: CoursePlatform[] = ["boot.dev", "freeCodeCamp", "Mimo", "CBT Nuggets", "Custom"];
/** Platforms of IT certification video courses, not coding courses: onboarding lists them in their own group. */
export const IT_TRAINING_PLATFORMS: CoursePlatform[] = ["CBT Nuggets"];

/** The skills the hub is built around; a course may also name others. */
export const SKILLS = ["python", "go", "typescript", "javascript", "react", "html", "css"];
export const SKILL_NAME: Record<string, string> = {
  python: "Python", go: "Go", typescript: "TypeScript", javascript: "JavaScript", react: "React", html: "HTML", css: "CSS",
};

/**
 * One lesson of a course chapter, as the platform lists it (a freeCodeCamp block: workshop, lab, lecture, review,
 * quiz or exam; a Mimo learn, practice, guided-project or optional-project). Ids are unique in the pack. A chapter is
 * done without its "optional-project" lessons (core/courses.ts).
 */
export interface Lesson {
  id: string;
  title: string;
  /** The platform's label for it ("workshop", "lab"). */
  kind: string;
  /** How many steps it has (1 or more). */
  steps: number;
}

/** A ticked lesson: the day, and `live` when it was ticked while studying (not entered at onboarding): only those pay XP. */
export interface LessonTick {
  on: Day;
  live?: true;
}

/** What every pack has: the outline that logging, focus, history, heatmap and the coach read. */
export interface PackBase {
  id: string;
  name: string;
  /** The vendor's blueprint document, or the course's own page. */
  officialUrl: string;
  /** Day the official document was retrieved. */
  retrieved: Day;
  /** Cert: exam domains. Course: the course's top-level parts (one when it has none), equal weights summing to 100. */
  domains: { id: string; name: string; weight: number }[];
  /**
   * Cert: leaf topics; `details` are the vendor's sub-bullets (coach and quiz prompts use them).
   * Course: chapters, in course order; `lessons` when the platform lists them (freeCodeCamp, Mimo).
   */
  subtopics: { id: string; domainId: string; text: string; details?: string[]; lessons?: Lesson[] }[];
  suggestedSources?: SuggestedSource[];
}

export interface CertPack extends PackBase {
  kind?: "cert";
  vendor: Vendor;
  level: CertLevel;
  examCode: string;
  blueprintVersion: string;
  /** Score scale of practice exams for this cert (ExSim SCOR uses 1000). */
  scoreScale: number;
  /** Passing score on scoreScale, when the vendor publishes one. */
  passingScore?: number;
  /** How the cert stays current, from the vendor's recertification policy. Bundled packs have one; custom packs may not. */
  renewal?: CertRenewal;
  /** Something to know about the blueprint, shown on its Blueprint (how the domain weights were worked out). */
  note?: string;
}

/**
 * A cert's renewal rules (core/renewal.ts derives expiry from them). A renewal by another cert or by credits only
 * counts while the cert is still active; each renewal starts a new cycle of `validityYears` from its day.
 */
export interface CertRenewal {
  /** Years one pass or renewal keeps the cert active; null: it never expires. */
  validityYears: number | null;
  /** Continuing-education credits (Cisco CE credits, CompTIA CEUs) that renew it within one cycle. */
  ceCredits?: number;
  /** Packs whose pass (or recertification) renews it fully. */
  renewedBy?: string[];
  /** Any cert of the same vendor at a higher level renews it fully. */
  renewedByHigher?: boolean;
  /** Packs whose pass grants this many credits toward `ceCredits` (two Cisco concentration exams renew a CCNP). */
  ceFrom?: Record<string, number>;
  /** One line on how to renew, from the policy. */
  note?: string;
  /** The vendor's recertification policy page that was read. */
  policyUrl: string;
  /** Day the policy page was read. */
  retrieved: Day;
}

/** A course's place in an ordered path of courses (a boot.dev career path). */
export interface CoursePath {
  id: string;
  name: string;
  /** 1-based position in the path. */
  order: number;
}

/** A coding course: its chapters are `subtopics`. No exam code, blueprint version, score scale or vendor. */
export interface CoursePack extends PackBase {
  kind: "course";
  platform: CoursePlatform;
  /** Skills it teaches, lower case ("python", "go"). The Skills screen groups courses by these. */
  skills: string[];
  /** Every path the course is part of, each with the course's place in it. Paths share courses. */
  paths?: CoursePath[];
  /** Something to know about the chapter list, shown on the course's Blueprint (sections not released yet). */
  note?: string;
}

export type Pack = CertPack | CoursePack;

export const isCoursePack = (p: Pack): p is CoursePack => p.kind === "course";
export const isCertPack = (p: Pack): p is CertPack => p.kind !== "course";

/**
 * One course of a degree program, as the school's program guide / catalog lists it. Courses of two programs are the
 * same course when their codes match, else when their titles match exactly (core/degree.ts `carryOver`).
 */
export interface DegreeCourse {
  /** The school's course code (WGU "D322"); a custom degree's own code. Unique in the program. */
  code: string;
  title: string;
  /** Competency units (WGU) or credits. */
  cus: number;
  /** Term of the guide's standard path (1-based), when it gives one. */
  term?: number;
  /** The guide's group for the course (WGU "Areas of Study"); the degree plan and skill tree group by it. */
  area?: string;
  /** A cert the guide says the course is aligned with. `packIds`: the bundled cert packs it is made of. */
  cert?: { name: string; packIds?: string[] };
  /** True when the plan lists it as an elective (one choice of several), not a required course. */
  elective?: boolean;
}

/**
 * A college degree program: a third pack kind beside certs and courses, kept apart from `Pack` (it has no domains or
 * topics), so cert and course code never sees one. Bundled ones are in `core/packs/degrees.ts`; custom ones in
 * `AppData.customDegrees`. `validatePack` checks it.
 */
export interface DegreePack {
  kind: "degree";
  id: string;
  /** "Western Governors University"; any school for a custom degree. */
  school: string;
  /** The program's name, as the guide prints it. */
  name: string;
  /** The school's program code (WGU "BSCSIA"). */
  programCode: string;
  /** The catalog version the course list is from (WGU "202610"). */
  catalogVersion: string;
  /** Day that catalog version or guide was published. */
  catalogDate?: Day;
  /** CUs or credits to graduate: the courses' sum. */
  totalCUs: number;
  /** The program guide that was read (https); "" for a custom degree. */
  officialUrl: string;
  /** The program's own page. */
  programUrl?: string;
  /** The catalog the course codes were read from. */
  catalogUrl?: string;
  retrieved: Day;
  /** In the guide's standard-path order. */
  courses: DegreeCourse[];
  /** A degree imported from the school's own plan: the text read from the file (the file itself is not kept). */
  sourceNote?: string;
}

export type AnyPack = Pack | DegreePack;
/** Reads any pack's kind: degrees are never cert or course packs. */
export const isDegreePack = (p: AnyPack | { kind?: unknown }): p is DegreePack => p.kind === "degree";

/** Where one course of a degree stands. "not-started" is never stored: a course with no state is not started. */
export type DegreeCourseStatus = "not-started" | "in-progress" | "passed" | "transferred";
export const DEGREE_COURSE_STATUSES: DegreeCourseStatus[] = ["not-started", "in-progress", "passed", "transferred"];

export interface DegreeCourseState {
  status: Exclude<DegreeCourseStatus, "not-started">;
  /** Passed: the day it was passed. Transferred: the day the credit was applied, when known. */
  on?: Day;
  /** Carried over from another program on a switch: that program's course code (XP counts the course once). */
  via?: string;
}

/** One term (WGU: six months from `start`) and the courses enrolled in it. */
export interface DegreeTerm {
  id: string;
  start: Day;
  /** Course codes. */
  courses: string[];
}

/** The user's place in one degree program. Nothing is pre-filled: every course starts not started. */
export interface DegreeTrack {
  id: string;
  packId: string;
  /** Course code -> its state; missing = not started. */
  courses: Record<string, DegreeCourseState>;
  terms: DegreeTerm[];
  /** Graduation day the user aims for (on-time pace). */
  targetDate?: Day;
  /** The degree track this one was switched from (Profile's program switch). That track is kept. */
  switchedFrom?: string;
}

export type EntryType = "read" | "video" | "lab" | "practice-exam" | "flashcards" | "quiz" | "other";
export const ENTRY_TYPES: EntryType[] = ["read", "video", "lab", "practice-exam", "flashcards", "quiz", "other"];

export interface LogEntry {
  id: string;
  /** ISO timestamp. */
  at: string;
  trackId: string;
  type: EntryType;
  minutes: number;
  subtopicIds: string[];
  /** Overall score, on the pack's scoreScale or a percentage. */
  score?: number;
  /** Per-domain scores as percentages 0-100, keyed by domain id. */
  domainScores?: Record<string, number>;
  sourceId?: string;
  examLabel?: string;
  note?: string;
  /** Imported history: counts for coverage and XP, never for streaks or caps. */
  backfill?: boolean;
  /** Quiz entries from a practice test: how many questions on its topic the score is from (readiness trusts more). */
  questions?: number;
}

export type Confidence = 0 | 1 | 2 | 3 | 4 | 5;

export interface ConfidenceEvent {
  at: string;
  /** Subtopic ids repeat across packs ("1.1"), so every rating belongs to a track. */
  trackId: string;
  subtopicId: string;
  value: Confidence;
  /** Entered at onboarding: what was already known, so pace doesn't count it as this week's gain. */
  baseline?: boolean;
}

export type SourceKind = "practice-exam" | "course" | "book" | "lab-platform" | "other";
export const SOURCE_KINDS: SourceKind[] = ["practice-exam", "course", "book", "lab-platform", "other"];

export interface SourceSection {
  id: string;
  name: string;
  subtopicIds: string[];
  done?: Day;
}

export interface Source {
  id: string;
  trackId: string;
  kind: SourceKind;
  name: string;
  url?: string;
  sections?: SourceSection[];
}

/** A studied pack: a cert or a course. The name is historical. */
export interface CertTrack {
  id: string;
  packId: string;
  examDate?: Day;
  targetConfidence: number;
  /** Course tracks: chapter (subtopic id) -> the day it was ticked. Ticking pays no XP. */
  chaptersDone?: Record<string, Day>;
  /**
   * Course tracks with lessons: lesson id -> its tick. A chapter is ticked when all its lessons are; a ticked chapter
   * shows all its lessons done.
   */
  lessonsDone?: Record<string, LessonTick>;
  /** The lesson in progress and the step reached in it (1-based). */
  lessonAt?: { id: string; step: number };
  /**
   * Cert tracks: the latest practice exam's check of the readiness estimate (core/readiness.ts); its `offset`
   * corrects the estimate. Rewritten whenever a practice exam is logged, edited or deleted.
   */
  readinessCheck?: ReadinessCheck;
}

/** A practice exam set against the readiness estimate made just before it. Percentages. */
export interface ReadinessCheck {
  /** The practice exam's log entry. */
  entryId: string;
  at: string;
  /** What the estimate said just before it. */
  predicted: number;
  /** What the practice exam scored. */
  actual: number;
  /** Points added to ratings and quiz accuracy from now on (actual minus what they alone predicted). */
  offset: number;
}

export type QuestKind = "domain-minutes" | "domain-lab" | "raise-weak" | "course-chapter" | "course-minutes";

export interface Quest {
  id: string;
  day: Day;
  trackId: string;
  kind: QuestKind;
  domainId?: string;
  target: number;
  label: string;
}

export interface Project {
  id: string;
  name: string;
  archived: boolean;
}

export type TaskStatus = "todo" | "doing" | "done";
export const TASK_STATUSES: TaskStatus[] = ["todo", "doing", "done"];

/** A work task. Its focus minutes are derived from work focus sessions, never stored. */
export interface WorkTask {
  id: string;
  projectId: string;
  title: string;
  status: TaskStatus;
  due?: Day;
  notes?: string;
}

/** A home to-do on the Personal screen. Earns no XP and never goes into AI prompts. */
export interface Todo {
  id: string;
  title: string;
  due?: Day;
  /** The day it was ticked off; missing while open. */
  done?: Day;
}

export type FocusKind = "study" | "work" | "free";
export const FOCUS_KINDS: FocusKind[] = ["study", "work", "free"];

export interface FocusSession {
  id: string;
  /** ISO timestamps. Pauses move `start` forward, so end - start is the time focused. */
  start: string;
  end: string;
  kind: FocusKind;
  /** Study rounds: the subtopic, with its track (subtopic ids repeat across packs). */
  trackId?: string;
  subtopicId?: string;
  /** Work rounds. */
  taskId?: string;
  completed: boolean;
  /** Study rounds: the log entry that earned the XP. */
  entryId?: string;
}

/** Exercises with a rep count and an on/off switch, in rotation order. Water is always available. */
export type Exercise = "pushups" | "dips" | "pullups";
export const EXERCISES: Exercise[] = ["pushups", "dips", "pullups"];
export type BreakKind = Exercise | "water";
export const BREAK_KINDS: BreakKind[] = [...EXERCISES, "water"];

export interface BreakEvent {
  /** ISO timestamp. */
  at: string;
  exercise: BreakKind;
  /** Water counts glasses. */
  reps: number;
  result: "done" | "skipped";
}

export interface FocusSettings {
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  /** A long break follows every this many focus rounds. */
  roundsPerLong: number;
}

export type ExerciseSettings = Record<Exercise, { reps: number; enabled: boolean }>;

export type Theme = "phosphor" | "netrunner" | "redteam" | "blueteam" | "amber"
  | "synthwave" | "ghost" | "nightshift" | "daylight";
export const THEMES: Theme[] = ["phosphor", "netrunner", "redteam", "blueteam", "amber", "synthwave", "ghost", "nightshift", "daylight"];

/** "retro" draws Canopy's own bevelled title bar and border; "standard" is the Windows one. */
export type WindowFrame = "retro" | "standard";
export const WINDOW_FRAMES: WindowFrame[] = ["retro", "standard"];

export type AiProvider = "anthropic" | "claude-code" | "openai" | "xai";
export const AI_PROVIDERS: AiProvider[] = ["anthropic", "claude-code", "openai", "xai"];

export type FocusMusic = "off" | "lofi" | "classical" | "windows";
export const FOCUS_MUSIC: FocusMusic[] = ["off", "lofi", "classical", "windows"];

export interface Settings {
  focus: FocusSettings;
  focusMusic: FocusMusic;
  /** Offline stations can follow Focus. Playback itself is never saved. */
  musicFollowsTimer: boolean;
  /** Music volume in percent; does not affect notifications. */
  focusVolume: number;
  /** Local shortcuts only. Never save Windows media session ids or playing track metadata. */
  spotifyPlaylists: { name: string; url: string }[];
  exercises: ExerciseSettings;
  theme: Theme;
  windowFrame: WindowFrame;
  aiProvider: AiProvider;
  /** Chosen model per provider; "" means none chosen yet. */
  aiModels: Record<AiProvider, string>;
  aiIncludeNotes: boolean;
  lastEntryType: EntryType;
  lastMinutes: number;
  /** Track of the last session added: the Log dialog opens on it while it is active. Older files have none. */
  lastTrackId?: string;
  /** Decorative matrix-rain canvas (Settings toggle). Always off under prefers-reduced-motion. */
  backgroundAnimation: boolean;
  /** Fireworks (or a glow under reduced motion) on every completion (core/celebrate.ts). */
  celebrate: boolean;
  /** The how-to line under each tab's title (sidebar "Hide tips" / "Show tips"). */
  showTips: boolean;
  /** Look for a new version when the app opens, at most once a day. It only shows a banner. */
  checkUpdatesOnStart: boolean;
  /** Day of the last check made on opening. */
  lastUpdateCheck?: Day;
  /** The user's own practice-test prompt templates (Settings > AI coach); a missing one uses the built-in template. */
  quizTemplates: Partial<Record<QuizTemplateKind, string>>;
}

/** Practice-test prompt templates: one for cert topics, one for course chapters. */
export type QuizTemplateKind = "cert" | "course";

/** A cert the user already holds (never a course). Earns a trophy and EARNED_CERT_XP (derived, never stored). */
export interface EarnedCert {
  packId: string;
  /** Day it was earned (passed). Without it the expiry can't be worked out. */
  on?: Day;
  /** Days the user renewed it (Mark renewed: a retaken exam, a renewal course). Pay no XP. */
  renewals?: Day[];
  /** Continuing-education credits logged toward renewing it. Pay no XP. */
  ce?: CeCredit[];
}

/** Continuing-education credits earned on a day (a course, an event), logged toward one earned cert. */
export interface CeCredit {
  on: Day;
  credits: number;
  note?: string;
}

export interface Profile {
  earned: EarnedCert[];
  /** Tracks studied now, in the order the user arranged them (Today's order). Empty: the app asks for a goal. */
  activeTrackIds: string[];
  /** The active track Blueprint, Sources and History show ("Viewing"). Always one of activeTrackIds when set. */
  viewTrackId?: string;
  /** The degree track being pursued (Today's degree card, Learn > Degree). Other degree tracks are kept. */
  degreeId?: string;
}

export type FocusTarget =
  | { kind: "study"; trackId: string; subtopicId: string }
  | { kind: "work"; taskId: string }
  | { kind: "free" };

/**
 * Plain JSON, so it can be saved and picked up after a restart. Time left is always endsAt minus now
 * (minus pausedAt while paused), never a counter. `done` counts finished focus rounds.
 */
export type RoundState =
  | { phase: "idle"; done: number }
  | {
      phase: "focus"; done: number;
      /** Becomes the FocusSession id. */
      id: string;
      target: FocusTarget;
      /** Moves with endsAt on resume, so it is not the wall-clock start: end - start is time focused. */
      startedAt: string;
      endsAt: string; pausedAt?: string;
    }
  | { phase: "break"; done: number; long: boolean; endsAt: string; pausedAt?: string };

export interface BreakPrompt {
  exercise: BreakKind;
  /** Water counts glasses. */
  reps: number;
}

/** The running timer, saved with the data so a restart resumes it. */
export interface FocusRun {
  state: RoundState;
  /** The break prompt waiting for Did it / Skip; empty when answered. */
  prompt: BreakPrompt[];
}

export interface ProcedureStep {
  /** Inline Markdown. */
  title: string;
  /** Markdown: everything under the step. */
  body: string;
  /** ISO timestamp; unchecked steps have none. */
  checkedAt?: string;
}

/** The imported file as it was, so it can be re-parsed after a parser fix. */
export type ProcedureSource =
  | { kind: "md"; text: string }
  | { kind: "docx"; document: string; styles?: string; numbering?: string; rels?: string };

/** An imported work procedure or a note from a folder. Earns no XP. */
export interface Procedure {
  id: string;
  /** Folder imports only: root/subfolder/file.ext, never an absolute filesystem path. */
  path?: string;
  /** Open as a note. Parsed steps, if any, keep their progress when switching views. */
  asNote?: true;
  name: string;
  importedAt: string;
  source: ProcedureSource;
  intro: string;
  steps: ProcedureStep[];
  startedAt?: string;
  finishedAt?: string;
  lastRunAt?: string;
}

/**
 * One multiple-choice question of a practice test (core/testSession.ts). The AI writes it; the app checks it,
 * shuffles its choices and scores it.
 */
export interface TestQuestion {
  id: string;
  /** The topic (cert) or chapter (course) it tests, on the session's pack. */
  subtopicId: string;
  q: string;
  /** Exactly 4, shown as A-D. */
  choices: string[];
  /** Index of the right choice, 0-3. */
  answer: number;
  /** Why the right answer is right: teaches the concept. */
  explanation: string;
  /** Aligned with `choices`: why each wrong choice is wrong; the right answer's slot is "". */
  whyWrong: string[];
  /** Where it comes from: the blueprint id and the vendor sub-point it tests. */
  reference?: { blueprintId: string; subPoint?: string };
}

/** A practice test being taken or taken already. Quizzes now; full practice exams later use the same engine. */
export interface TestSession {
  id: string;
  trackId: string;
  packId: string;
  kind: "quiz" | "exam";
  questions: TestQuestion[];
  /** Chosen answer per question; null while unanswered. */
  chosen: (number | null)[];
  flagged: boolean[];
  /** The question shown. */
  index: number;
  /** ISO timestamps. */
  startedAt: string;
  submittedAt?: string;
  /** Slot for a timer (minutes); no timer yet. */
  timeLimitMin?: number;
  /** The quiz log entries made on submit, one per topic, so History can reopen the review. */
  entryIds?: string[];
  /** Time spent in earlier sittings of a test left and resumed (ms). Time away isn't study time. */
  activeMs?: number;
  /** When the current sitting began (ISO); none is `startedAt`. */
  sittingAt?: string;
  /** The last answer, flag or move of the current sitting (ISO): where a sitting left off ends. */
  lastAt?: string;
}

export interface AppData {
  schemaVersion: 4;
  profile: Profile;
  tracks: CertTrack[];
  entries: LogEntry[];
  confidence: ConfidenceEvent[];
  sources: Source[];
  quests: Quest[];
  projects: Project[];
  tasks: WorkTask[];
  /** Personal to-dos. Older files have none. */
  todos: Todo[];
  focusSessions: FocusSession[];
  breaks: BreakEvent[];
  /** Timer state. Older v3 files have none and start idle. */
  focusRun: FocusRun;
  settings: Settings;
  /** Imported cert packs and custom courses ("Custom"). They travel with backups and data export. Older files have none. */
  customPacks: Pack[];
  /** Imported procedures and notes. Work material: never goes into AI prompts. Older files have none. */
  procedures: Procedure[];
  /** Degree tracks, the pursued one first or not (`profile.degreeId` says which). Never deleted. Older files have none. */
  degrees: DegreeTrack[];
  /** The user's own degree programs (any school), built from a pasted course list. Older files have none. */
  customDegrees: DegreePack[];
  /** The last submitted practice tests, newest last (`MAX_TEST_HISTORY`), for History's review. Older files have none. */
  testHistory: TestSession[];
  /** Question stems asked per track, newest last (`MAX_STEMS`), so a new test doesn't repeat them. Older files have none. */
  recentStems: Record<string, string[]>;
  /** Getting started as far as it got, so closing the app partway loses nothing. Gone once it starts. Older files have none. */
  setupDraft?: SetupDraft;
  /** Practice tests started and not submitted, newest last (`MAX_OPEN_TESTS`), so they can be resumed. Older files have none. */
  openTests?: TestSession[];
}

/** What getting started had picked, the step it was on and, on the progress step, which cert or course. */
export interface SetupDraft {
  plan: OnboardingPlan;
  step: OnboardingStep;
  item: number;
}
