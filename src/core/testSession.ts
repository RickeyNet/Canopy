/**
 * The practice-test engine: one session of multiple-choice questions, answered, flagged and moved through like an
 * exam, then submitted and scored. Quizzes use it now; full practice exams will reuse it. The AI only writes the
 * questions and explanations (prompts in aiContext.ts); everything here is checked, shuffled and scored by the app.
 */
import { jsonObjects } from "./aiContext";
import type { LogEntry, Pack, TestQuestion, TestSession } from "./types";

export const CHOICES = 4;
export const LETTERS = ["A", "B", "C", "D"] as const;
/** Submitted sessions kept for History's review. */
export const MAX_TEST_HISTORY = 10;
/** Unfinished tests kept for resuming; the oldest goes first. */
export const MAX_OPEN_TESTS = 5;
/** Question stems kept per track so a new test doesn't ask them again. */
export const MAX_STEMS = 200;
/** Longest stored text of one field from the AI; longer ones are cut. */
const MAX_TEXT = 4000;

/** A fresh session at question 1, nothing answered or flagged. */
export function createSession(o: { id: string; trackId: string; packId: string; kind?: TestSession["kind"]; questions: TestQuestion[]; startedAt: string; timeLimitMin?: number }): TestSession {
  return {
    id: o.id,
    trackId: o.trackId,
    packId: o.packId,
    kind: o.kind ?? "quiz",
    questions: o.questions,
    chosen: o.questions.map(() => null),
    flagged: o.questions.map(() => false),
    index: 0,
    startedAt: o.startedAt,
    ...(o.timeLimitMin ? { timeLimitMin: o.timeLimitMin } : {}),
  };
}

const done = (s: TestSession) => s.submittedAt !== undefined;
const clampIndex = (s: TestSession, i: number) => Math.max(0, Math.min(s.questions.length - 1, i));

/** Pick a choice (0-3) for a question, the shown one by default. Ignored after submit or for a bad choice. */
export function answer(s: TestSession, choice: number, i = s.index): TestSession {
  if (done(s) || !Number.isInteger(choice) || choice < 0 || choice >= CHOICES || !s.questions[i]) return s;
  const chosen = [...s.chosen];
  chosen[i] = choice;
  return { ...s, chosen };
}

/** Clear the answer of a question. */
export function clearAnswer(s: TestSession, i = s.index): TestSession {
  if (done(s) || !s.questions[i]) return s;
  const chosen = [...s.chosen];
  chosen[i] = null;
  return { ...s, chosen };
}

/** Show question i (0-based), kept within the test. Works after submit too: the review steps the same way. */
export const jump = (s: TestSession, i: number): TestSession => ({ ...s, index: clampIndex(s, i) });
export const next = (s: TestSession) => jump(s, s.index + 1);
export const back = (s: TestSession) => jump(s, s.index - 1);

/** Flag or unflag a question for review (the shown one by default). */
export function toggleFlag(s: TestSession, i = s.index): TestSession {
  if (done(s) || !s.questions[i]) return s;
  const flagged = [...s.flagged];
  flagged[i] = !flagged[i];
  return { ...s, flagged };
}

/** 0-based indexes of the unanswered questions. */
export const unanswered = (s: TestSession) => s.chosen.flatMap((c, i) => (c === null ? [i] : []));
/** 0-based indexes of the flagged questions. */
export const flaggedOnes = (s: TestSession) => s.flagged.flatMap((f, i) => (f ? [i] : []));

/** Mark the session as used at `at`: a later resume counts this sitting up to here. */
export const touch = (s: TestSession, at: string): TestSession => (done(s) ? s : { ...s, lastAt: at });

/**
 * Start a new sitting of a saved test at `at`: the last sitting counts up to its last answer, flag or move, and the
 * time between is left out of the study minutes.
 */
export function resume(s: TestSession, at: string): TestSession {
  if (done(s)) return s;
  const began = Date.parse(s.sittingAt ?? s.startedAt);
  const ended = Date.parse(s.lastAt ?? s.sittingAt ?? s.startedAt);
  return { ...s, activeMs: (s.activeMs ?? 0) + Math.max(0, ended - began), sittingAt: at, lastAt: at };
}

/** Time spent answering, over every sitting, up to `at` (ms). */
export const activeTime = (s: TestSession, at: string) =>
  (s.activeMs ?? 0) + Math.max(0, Date.parse(at) - Date.parse(s.sittingAt ?? s.startedAt));

/** Unanswered so far: how far an unfinished test got, for its Resume button. */
export const answeredCount = (s: TestSession) => s.chosen.filter((c) => c !== null).length;

/** End the test: no more answers or flags. Unanswered questions count as wrong. Back at question 1 for the review. */
export function submit(s: TestSession, at: string): TestSession {
  if (done(s)) return s;
  return { ...s, submittedAt: at, index: 0 };
}

export const isRight = (s: TestSession, i: number) => s.chosen[i] === s.questions[i]?.answer;
/** 0-based indexes of the questions answered wrong or not at all. */
export const wrongOnes = (s: TestSession) => s.questions.flatMap((_, i) => (isRight(s, i) ? [] : [i]));

export interface Tally {
  id: string;
  correct: number;
  total: number;
  /** Whole percent. */
  pct: number;
}

export interface Score extends Tally {
  /** Per subtopic, in the order first asked. */
  bySubtopic: Tally[];
  /** Per domain of the pack, in the pack's order; only domains with a question. */
  byDomain: Tally[];
}

const pctOf = (c: number, t: number) => (t ? Math.round((c / t) * 100) : 0);

/** Overall, per-topic and per-domain results. Unanswered questions count as wrong. */
export function score(s: TestSession, pack: Pack): Score {
  const subs = new Map<string, Tally>();
  const doms = new Map<string, Tally>();
  const add = (m: Map<string, Tally>, id: string, right: boolean) => {
    const t = m.get(id) ?? { id, correct: 0, total: 0, pct: 0 };
    t.total++;
    if (right) t.correct++;
    t.pct = pctOf(t.correct, t.total);
    m.set(id, t);
  };
  let correct = 0;
  s.questions.forEach((q, i) => {
    const right = isRight(s, i);
    if (right) correct++;
    add(subs, q.subtopicId, right);
    const domainId = pack.subtopics.find((x) => x.id === q.subtopicId)?.domainId;
    if (domainId !== undefined) add(doms, domainId, right);
  });
  const byDomain = pack.domains.flatMap((d) => (doms.has(d.id) ? [doms.get(d.id)!] : []));
  return { id: s.id, correct, total: s.questions.length, pct: pctOf(correct, s.questions.length), bySubtopic: [...subs.values()], byDomain };
}

/**
 * The quiz log entries for a submitted session: one per topic covered, scored on that topic's questions. The
 * session's minutes (at least 1) are split by question count, largest remainders first, so they add up.
 */
export function quizEntries(s: TestSession, pack: Pack, newId: () => string): LogEntry[] {
  if (!done(s)) return [];
  const minutes = Math.max(1, Math.round(activeTime(s, s.submittedAt!) / 60_000));
  const { bySubtopic } = score(s, pack);
  const n = s.questions.length;
  const raw = bySubtopic.map((t) => (minutes * t.total) / n);
  const mins = raw.map(Math.floor);
  let left = minutes - mins.reduce((a, b) => a + b, 0);
  for (const i of raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i)) {
    if (left-- <= 0) break;
    mins[i]++;
  }
  return bySubtopic.map((t, i) => ({
    id: newId(), at: s.submittedAt!, trackId: s.trackId, type: "quiz", minutes: mins[i], subtopicIds: [t.id], score: t.pct, questions: t.total,
  }));
}

/** Text of a stem for comparing: lower case, single spaces. */
export const stemKey = (q: string) => q.toLowerCase().replace(/\s+/g, " ").trim();

/** The track's stem list with a session's stems added (no repeats), newest last, at most MAX_STEMS. */
export function addStems(old: string[], s: TestSession): string[] {
  const fresh = s.questions.map((q) => q.q);
  const keys = new Set(fresh.map(stemKey));
  return [...old.filter((x) => !keys.has(stemKey(x))), ...fresh].slice(-MAX_STEMS);
}

// ---------- AI output ----------

const str = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const cut = (v: string) => v.trim().slice(0, MAX_TEXT);

/** A choice index from a number, a digit string or a letter A-D. */
function choiceIndex(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isInteger(v)) return v;
  if (typeof v !== "string") return undefined;
  const t = v.trim().toUpperCase();
  if (/^[0-3]$/.test(t)) return Number(t);
  const l = LETTERS.indexOf(t as (typeof LETTERS)[number]);
  return l >= 0 ? l : undefined;
}

/**
 * The per-choice "why wrong" texts, aligned with the choices (right answer ""), or undefined when one is missing.
 * Accepts an object keyed by index or letter, an array of 4 (the right one empty) or an array of 3 in choice order.
 */
function whyWrongOf(v: unknown, answerIx: number): string[] | undefined {
  const out = ["", "", "", ""];
  if (Array.isArray(v)) {
    if (v.length === CHOICES) {
      for (let i = 0; i < CHOICES; i++) if (i !== answerIx) out[i] = str(v[i]) ? cut(v[i]) : "";
    } else if (v.length === CHOICES - 1) {
      let k = 0;
      for (let i = 0; i < CHOICES; i++) if (i !== answerIx) out[i] = str(v[k]) ? cut(v[k++]) : (k++, "");
    } else return undefined;
  } else if (v && typeof v === "object") {
    for (const [key, text] of Object.entries(v)) {
      const i = choiceIndex(key);
      if (i !== undefined && i >= 0 && i < CHOICES && i !== answerIx && str(text)) out[i] = cut(text);
    }
  } else return undefined;
  return out.every((t, i) => i === answerIx || t !== "") ? out : undefined;
}

/** Fisher-Yates order of 0..n-1 from a random source in [0, 1). */
export function shuffledOrder(n: number, rand: () => number): number[] {
  const order = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The question with its choices reordered; the answer and each whyWrong move with their choice. */
export function shuffleChoices(q: TestQuestion, rand: () => number): TestQuestion {
  const order = shuffledOrder(q.choices.length, rand);
  return { ...q, choices: order.map((i) => q.choices[i]), whyWrong: order.map((i) => q.whyWrong[i]), answer: order.indexOf(q.answer) };
}

/**
 * The usable questions from the AI's parsed reply, choices shuffled. Dropped: no stem, not exactly 4 distinct
 * choices, no valid answer, no explanation, a wrong choice without its whyWrong, a topic the pack doesn't have
 * (`allowed`, default every topic of the pack), or a stem asked already in this reply.
 */
export function validateQuestions(raw: unknown, pack: Pack, opts: { newId: () => string; rand?: () => number; allowed?: string[] }): { questions: TestQuestion[]; dropped: number } {
  const list = Array.isArray(raw) ? raw : [];
  const rand = opts.rand ?? Math.random;
  const allowed = new Set(opts.allowed ?? pack.subtopics.map((s) => s.id));
  const seen = new Set<string>();
  const questions: TestQuestion[] = [];
  for (const v of list) {
    const q = checkQuestion(v, pack, allowed, opts.newId);
    if (!q || seen.has(stemKey(q.q))) continue;
    seen.add(stemKey(q.q));
    questions.push(shuffleChoices(q, rand));
  }
  return { questions, dropped: list.length - questions.length };
}

function checkQuestion(v: unknown, pack: Pack, allowed: Set<string>, newId: () => string): TestQuestion | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const subtopicId = typeof o.subtopicId === "string" ? o.subtopicId.trim() : typeof o.topic === "string" ? o.topic.trim() : "";
  if (!allowed.has(subtopicId) || !pack.subtopics.some((s) => s.id === subtopicId)) return undefined;
  if (!str(o.q) || !Array.isArray(o.choices) || o.choices.length !== CHOICES || !o.choices.every(str)) return undefined;
  const choices = (o.choices as string[]).map(cut);
  if (new Set(choices.map((c) => c.toLowerCase())).size !== CHOICES) return undefined;
  const answerIx = choiceIndex(o.answer);
  if (answerIx === undefined || answerIx < 0 || answerIx >= CHOICES) return undefined;
  if (!str(o.explanation)) return undefined;
  const whyWrong = whyWrongOf(o.whyWrong, answerIx);
  if (!whyWrong) return undefined;
  const ref = o.reference && typeof o.reference === "object" ? (o.reference as Record<string, unknown>) : undefined;
  const reference = ref && str(ref.blueprintId)
    ? { blueprintId: cut(ref.blueprintId), ...(str(ref.subPoint) ? { subPoint: cut(ref.subPoint) } : {}) }
    : undefined;
  return {
    id: newId(), subtopicId, q: cut(o.q), choices, answer: answerIx, explanation: cut(o.explanation), whyWrong,
    ...(reference ? { reference } : {}),
  };
}

/** Parse the AI's practice-test reply (raw JSON or JSON in prose or a code fence) into checked, shuffled questions. */
export function parseTestReply(text: string, pack: Pack, opts: { newId: () => string; rand?: () => number; allowed?: string[] }):
  { questions: TestQuestion[]; dropped: number } | { error: string } {
  const objects = jsonObjects(text);
  const obj = objects.find((o) => "questions" in o);
  if (!obj) return { error: "the reply wasn't valid practice-test data" };
  const r = validateQuestions((obj as { questions: unknown }).questions, pack, opts);
  if (!r.questions.length) return { error: "none of the questions were complete" };
  return r;
}

// ---------- Saved sessions ----------

const isStr = (v: unknown): v is string => typeof v === "string";
const validTime = (v: unknown): v is string => isStr(v) && !Number.isNaN(Date.parse(v));

function storedQuestion(v: unknown): TestQuestion | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const ok = isStr(o.id) && isStr(o.subtopicId) && isStr(o.q) && Array.isArray(o.choices) && o.choices.length === CHOICES &&
    o.choices.every(isStr) && Number.isInteger(o.answer) && (o.answer as number) >= 0 && (o.answer as number) < CHOICES &&
    isStr(o.explanation) && Array.isArray(o.whyWrong) && o.whyWrong.length === CHOICES && o.whyWrong.every(isStr);
  if (!ok) return undefined;
  const ref = o.reference && typeof o.reference === "object" ? (o.reference as Record<string, unknown>) : undefined;
  const reference = ref && isStr(ref.blueprintId) ? { blueprintId: ref.blueprintId, ...(isStr(ref.subPoint) ? { subPoint: ref.subPoint } : {}) } : undefined;
  return {
    id: o.id as string, subtopicId: o.subtopicId as string, q: o.q as string, choices: o.choices as string[], answer: o.answer as number,
    explanation: o.explanation as string, whyWrong: o.whyWrong as string[], ...(reference ? { reference } : {}),
  };
}

/** A saved session from data.json, repaired, or undefined when it can't be reviewed (no valid question). */
export function sessionOf(v: unknown): TestSession | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  if (!isStr(o.id) || !isStr(o.trackId) || !isStr(o.packId) || !validTime(o.startedAt) || !Array.isArray(o.questions)) return undefined;
  const keep = o.questions.map((q, i) => [storedQuestion(q), i] as const).filter(([q]) => q);
  if (!keep.length) return undefined;
  const chosenRaw = Array.isArray(o.chosen) ? o.chosen : [];
  const flaggedRaw = Array.isArray(o.flagged) ? o.flagged : [];
  const chosen = keep.map(([, i]) => {
    const c = chosenRaw[i];
    return Number.isInteger(c) && c >= 0 && c < CHOICES ? (c as number) : null;
  });
  const flagged = keep.map(([, i]) => flaggedRaw[i] === true);
  const questions = keep.map(([q]) => q!);
  const index = Number.isInteger(o.index) ? Math.max(0, Math.min(questions.length - 1, o.index as number)) : 0;
  return {
    id: o.id, trackId: o.trackId, packId: o.packId, kind: o.kind === "exam" ? "exam" : "quiz", questions, chosen, flagged, index,
    startedAt: o.startedAt,
    ...(validTime(o.submittedAt) ? { submittedAt: o.submittedAt } : {}),
    ...(typeof o.timeLimitMin === "number" && o.timeLimitMin > 0 ? { timeLimitMin: o.timeLimitMin } : {}),
    ...(Array.isArray(o.entryIds) && o.entryIds.every(isStr) ? { entryIds: o.entryIds as string[] } : {}),
    ...(typeof o.activeMs === "number" && Number.isFinite(o.activeMs) && o.activeMs > 0 ? { activeMs: o.activeMs } : {}),
    ...(validTime(o.sittingAt) ? { sittingAt: o.sittingAt } : {}),
    ...(validTime(o.lastAt) ? { lastAt: o.lastAt } : {}),
  };
}

/** Saved unfinished tests: valid, not submitted, ids unique, the newest MAX_OPEN_TESTS. */
export function openTestsOf(v: unknown): TestSession[] {
  const seen = new Set<string>();
  const out = (Array.isArray(v) ? v : []).map(sessionOf).filter((s): s is TestSession => !!s && !s.submittedAt && !seen.has(s.id) && !!seen.add(s.id));
  return out.slice(-MAX_OPEN_TESTS);
}

/** Saved sessions: only submitted, valid ones, ids unique, the newest MAX_TEST_HISTORY. */
export function testHistoryOf(v: unknown): TestSession[] {
  const seen = new Set<string>();
  const out = (Array.isArray(v) ? v : []).map(sessionOf).filter((s): s is TestSession => !!s && !!s.submittedAt && !seen.has(s.id) && !!seen.add(s.id));
  return out.slice(-MAX_TEST_HISTORY);
}

/** Saved stems per track: string lists only, at most MAX_STEMS each. */
export function recentStemsOf(v: unknown): Record<string, string[]> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(
    Object.entries(v).flatMap(([k, xs]) => (Array.isArray(xs) ? [[k, xs.filter(str).slice(-MAX_STEMS)]] : [])),
  );
}

/** The saved session that logged an entry, for History's Review. */
export const sessionForEntry = (history: TestSession[], entryId: string) => history.find((s) => s.entryIds?.includes(entryId));
