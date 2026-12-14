/**
 * Exam readiness: an estimate of the score a cert track would get on the real exam today, with a band and how sure
 * the estimate is. Derived on every render from the log; only the correction from the last practice exam
 * (`CertTrack.readinessCheck`) is stored.
 *
 * Each topic's mastery (0-100) mixes its evidence, each piece with a weight:
 * - a 25% prior (chance on a 4-choice question), always, with a small weight;
 * - the user's confidence rating, when one was given;
 * - recent quiz accuracy, recency-weighted, weighing more the more questions were answered;
 * - the latest practice exam's score for the topic's domain, weighing less as it gets older.
 * Ratings and quizzes are corrected by the track's offset (what the last practice exam said they over- or
 * under-estimate). Readiness is the mastery of the topics weighted by their domain's exam weight.
 */
import { addDays, daysBetween, localDay } from "./dates";
import type { AppData, CertPack, CertTrack, Day, LogEntry, ReadinessCheck, SuggestedSource } from "./types";

/** At or above: "Likely ready", and the point where a full practice exam is suggested. */
export const READY_PCT = 75;
/** At or above (and under READY_PCT): "Getting close". */
export const CLOSE_PCT = 60;
/** "About 75%": the practice-exam suggestion starts this close below READY_PCT. */
export const READY_SLACK = 2;
/** Days since the last practice exam after which a new one is suggested while studying. */
export const STALE_EXAM_DAYS = 14;
/** Studying means a session logged on the track in this many days. */
export const STUDYING_DAYS = 7;
/** No "ready" suggestion within this many days of a practice exam. */
export const EXAM_REST_DAYS = 3;
/** The correction from a practice exam is kept within this many points either way. */
export const MAX_OFFSET = 25;

const PRIOR_PCT = 25;
const PRIOR_W = 0.5;
const CONF_W = 1.5;
/** Weight of one quiz question answered today. */
const QUIZ_W_PER_Q = 0.5;
const QUIZ_HALF_LIFE = 21;
const EXAM_W = 4;
const EXAM_HALF_LIFE = 30;
/** Evidence weight at which a topic's certainty is one half. */
const HALF_SURE = 3;

/** A confidence rating (0-5) as a percentage: 0 is little better than guessing, 5 near-certain. */
export const confidencePct = (c: number) => 20 + c * 14;

export type Band = "not-ready" | "close" | "ready";
export const BAND_TEXT: Record<Band, string> = { "not-ready": "Not ready", close: "Getting close", ready: "Likely ready" };
export type Certainty = "low" | "medium" | "high";
export const CERTAINTY_TEXT: Record<Certainty, string> = { low: "Low certainty", medium: "Medium certainty", high: "High certainty" };

export const bandOf = (pct: number): Band => (pct >= READY_PCT ? "ready" : pct >= CLOSE_PCT ? "close" : "not-ready");
export const certaintyOf = (sure: number): Certainty => (sure >= 0.65 ? "high" : sure >= 0.4 ? "medium" : "low");

export interface TopicMastery {
  subtopicId: string;
  domainId: string;
  /** 0-100. */
  mastery: number;
  /** Total evidence weight (prior left out). */
  evidence: number;
  /** Readiness points this topic costs: its share of the exam times what it lacks. */
  cost: number;
  /** Effective quiz questions behind it (recency-weighted). */
  quizQuestions: number;
}

export interface Readiness {
  /** Whole percent. */
  pct: number;
  band: Band;
  /** 0-1: how much evidence is behind the estimate. */
  sure: number;
  certainty: Certainty;
  /** Plus or minus this many points. */
  margin: number;
  /** The correction from the last practice exam in use (0 without one). */
  offset: number;
  topics: TopicMastery[];
  /** The 3 topics costing the most points. */
  holdingBack: TopicMastery[];
}

const decay = (ageDays: number, halfLife: number) => Math.pow(0.5, Math.max(0, ageDays) / halfLife);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const byTime = (a: { at: string }, b: { at: string }) => Date.parse(a.at) - Date.parse(b.at);

/** Questions behind a quiz entry: its stored count, else the session's in testHistory, else 1. */
function questionsOf(data: AppData, e: LogEntry): number {
  if (typeof e.questions === "number" && Number.isInteger(e.questions) && e.questions > 0) return e.questions;
  const s = data.testHistory.find((t) => t.entryIds?.includes(e.id));
  const n = s?.questions.filter((q) => e.subtopicIds.includes(q.subtopicId)).length ?? 0;
  return n > 0 ? n : 1;
}

/** A practice exam's overall result as a percentage: its score on the pack's scale, else its domains by weight. */
export function examPct(e: LogEntry, pack: Pick<CertPack, "scoreScale" | "domains">): number | undefined {
  if (e.type !== "practice-exam") return undefined;
  if (typeof e.score === "number" && Number.isFinite(e.score) && pack.scoreScale > 0) return clamp((e.score / pack.scoreScale) * 100, 0, 100);
  const ds = e.domainScores;
  if (ds && pack.domains.every((d) => typeof ds[d.id] === "number")) {
    const w = pack.domains.reduce((n, d) => n + d.weight, 0);
    return w > 0 ? pack.domains.reduce((n, d) => n + ds[d.id] * d.weight, 0) / w : undefined;
  }
  return undefined;
}

interface Options {
  /** Count only evidence from before this ISO time (a prediction made before a practice exam). */
  before?: string;
  /** Leave practice exams out (the raw model a practice exam corrects). */
  noExams?: boolean;
  /** Override the stored correction. */
  offset?: number;
}

/** The readiness estimate of a cert track on `today`. */
export function readiness(data: AppData, pack: CertPack, track: CertTrack, today: Day, o: Options = {}): Readiness {
  const limit = o.before ? Date.parse(o.before) : Infinity;
  const offset = clamp(o.offset ?? track.readinessCheck?.offset ?? 0, -MAX_OFFSET, MAX_OFFSET);
  const entries = data.entries.filter((e) => e.trackId === track.id && Date.parse(e.at) < limit).sort(byTime);
  const age = (at: string) => daysBetween(localDay(at), today);

  // The latest rating of each topic.
  const rated = new Map<string, { at: number; value: number }>();
  for (const ev of data.confidence) {
    const t = Date.parse(ev.at);
    if (ev.trackId !== track.id || t >= limit) continue;
    const cur = rated.get(ev.subtopicId);
    if (!cur || t >= cur.at) rated.set(ev.subtopicId, { at: t, value: ev.value });
  }

  // The newest practice-exam result per domain: a domain score, else the exam's overall result at half weight.
  const exam = new Map<string, { pct: number; w: number }>();
  if (!o.noExams) {
    for (const e of entries) {
      if (e.type !== "practice-exam") continue;
      const overall = examPct(e, pack);
      for (const d of pack.domains) {
        const v = e.domainScores?.[d.id];
        if (typeof v === "number" && Number.isFinite(v)) exam.set(d.id, { pct: clamp(v, 0, 100), w: EXAM_W * decay(age(e.at), EXAM_HALF_LIFE) });
        else if (overall !== undefined) exam.set(d.id, { pct: overall, w: (EXAM_W / 2) * decay(age(e.at), EXAM_HALF_LIFE) });
      }
    }
  }

  const quizzes = entries.filter((e) => e.type === "quiz" && typeof e.score === "number" && Number.isFinite(e.score));
  const totalWeight = pack.domains.reduce((n, d) => n + d.weight, 0) || 1;
  const topics: TopicMastery[] = [];
  for (const d of pack.domains) {
    const subs = pack.subtopics.filter((s) => s.domainId === d.id);
    for (const s of subs) {
      const parts: { v: number; w: number }[] = [{ v: PRIOR_PCT, w: PRIOR_W }];
      const r = rated.get(s.id);
      if (r) parts.push({ v: clamp(confidencePct(r.value) + offset, 0, 100), w: CONF_W });
      let qw = 0, qsum = 0;
      for (const e of quizzes) {
        if (!e.subtopicIds.includes(s.id)) continue;
        const w = questionsOf(data, e) * decay(age(e.at), QUIZ_HALF_LIFE);
        qw += w;
        qsum += clamp(e.score!, 0, 100) * w;
      }
      if (qw > 0) parts.push({ v: clamp(qsum / qw + offset, 0, 100), w: qw * QUIZ_W_PER_Q });
      const x = exam.get(d.id);
      if (x && x.w > 0) parts.push({ v: x.pct, w: x.w });
      const wsum = parts.reduce((n, p) => n + p.w, 0);
      const mastery = parts.reduce((n, p) => n + p.v * p.w, 0) / wsum;
      const share = d.weight / totalWeight / subs.length;
      topics.push({ subtopicId: s.id, domainId: d.id, mastery, evidence: wsum - PRIOR_W, cost: share * (100 - mastery), quizQuestions: qw });
    }
  }

  let pct = 0, sure = 0;
  for (const d of pack.domains) {
    const ts = topics.filter((t) => t.domainId === d.id);
    if (!ts.length) continue;
    pct += (d.weight / totalWeight) * (ts.reduce((n, t) => n + t.mastery, 0) / ts.length);
    sure += (d.weight / totalWeight) * (ts.reduce((n, t) => n + t.evidence / (t.evidence + HALF_SURE), 0) / ts.length);
  }
  const whole = Math.round(pct);
  const holdingBack = [...topics].sort((a, b) => b.cost - a.cost || a.mastery - b.mastery).slice(0, 3);
  return {
    pct: whole, band: bandOf(whole), sure, certainty: certaintyOf(sure), margin: Math.round(5 + 25 * (1 - sure)),
    offset, topics, holdingBack,
  };
}

/** The last practice exam with a result on the track, if any. */
function lastScoredExam(data: AppData, pack: CertPack, trackId: string): LogEntry | undefined {
  return data.entries
    .filter((e) => e.trackId === trackId && examPct(e, pack) !== undefined)
    .sort(byTime)
    .pop();
}

/**
 * What a practice exam says about the estimate: `predicted` is what the meter showed just before it (with the
 * correction from the exam before), `actual` the exam's result, and `offset` the new correction: how far ratings and
 * quizzes alone were off (`actual` minus the estimate without practice exams), kept within MAX_OFFSET.
 */
export function checkAgainst(data: AppData, pack: CertPack, track: CertTrack, exam: LogEntry): ReadinessCheck | undefined {
  const actual = examPct(exam, pack);
  if (actual === undefined) return undefined;
  const day = localDay(exam.at);
  const prev = data.entries
    .filter((e) => e.trackId === track.id && e.id !== exam.id && Date.parse(e.at) < Date.parse(exam.at) && examPct(e, pack) !== undefined)
    .sort(byTime)
    .pop();
  const prevOffset = prev ? checkAgainst(data, pack, track, prev)?.offset ?? 0 : 0;
  const predicted = readiness(data, pack, track, day, { before: exam.at, offset: prevOffset }).pct;
  const raw = readiness(data, pack, track, day, { before: exam.at, noExams: true, offset: 0 }).pct;
  return {
    entryId: exam.id,
    at: exam.at,
    predicted,
    actual: Math.round(actual),
    offset: Math.round(clamp(actual - raw, -MAX_OFFSET, MAX_OFFSET)),
  };
}

/** The track's check from its latest scored practice exam; undefined when it has none. */
export function latestCheck(data: AppData, pack: CertPack, track: CertTrack): ReadinessCheck | undefined {
  const exam = lastScoredExam(data, pack, track.id);
  return exam ? checkAgainst(data, pack, track, exam) : undefined;
}

export interface ExamSuggestion {
  /** "ready": the estimate reached about READY_PCT; "stale": STALE_EXAM_DAYS or more since the last practice exam. */
  reason: "ready" | "stale";
  /** Days since the last practice exam, when there is one. */
  daysSince?: number;
  /** Where to take it: the pack's practice-exam source, else the track's own. */
  source?: { name: string; url?: string };
  /** True for Boson ExSim, whose report has the Category Breakdown the importer reads. */
  boson: boolean;
  steps: string[];
}

const BOSON_STEPS = (name: string) => [
  `Open ${name} and take a full exam in Simulation mode (timed, answers hidden until the end).`,
  "When it ends, open the score report and its Category Breakdown tab.",
  "Select the whole category list and copy it, or take a screenshot of it.",
  "Here, press Log practice exam, paste the list into Import score report (or choose the screenshot), check the scores and save.",
];
const OTHER_STEPS = (name: string) => [
  `Take a full, timed practice exam${name ? ` in ${name}` : ""}.`,
  "Open its results and find the score for each exam domain or category.",
  'Copy the list as lines like "1. Domain name 71% 31 Questions", or note each domain\'s percentage.',
  "Here, press Log practice exam, paste the list into Import score report (or type each domain's score), check them and save.",
];

/** The practice-exam source to suggest: the pack's first, else the track's own. */
export function examSource(data: AppData, pack: CertPack, trackId: string): { name: string; url?: string } | undefined {
  const fromPack: SuggestedSource | undefined = pack.suggestedSources?.find((s) => s.kind === "practice-exam");
  if (fromPack) return { name: fromPack.name, url: fromPack.url };
  const own = data.sources.find((s) => s.trackId === trackId && s.kind === "practice-exam");
  return own ? { name: own.name, ...(own.url ? { url: own.url } : {}) } : undefined;
}

/**
 * Whether to suggest a full practice exam: when the estimate reaches about READY_PCT and the last practice exam (if
 * any) scored under it and is more than EXAM_REST_DAYS old, or when STALE_EXAM_DAYS have passed since the last one
 * while the track is being studied (a session in the last STUDYING_DAYS).
 */
export function examSuggestion(data: AppData, pack: CertPack, track: CertTrack, today: Day, r = readiness(data, pack, track, today)): ExamSuggestion | null {
  const exams = data.entries.filter((e) => e.trackId === track.id && e.type === "practice-exam").sort(byTime);
  const last = exams[exams.length - 1];
  const daysSince = last ? daysBetween(localDay(last.at), today) : undefined;
  const lastPct = last ? examPct(last, pack) : undefined;
  const since = addDays(today, -STUDYING_DAYS);
  const studying = data.entries.some((e) => e.trackId === track.id && !e.backfill && e.type !== "practice-exam" && localDay(e.at) >= since);
  let reason: ExamSuggestion["reason"] | null = null;
  if (r.pct >= READY_PCT - READY_SLACK && (!last || ((lastPct === undefined || lastPct < READY_PCT) && daysSince! > EXAM_REST_DAYS))) reason = "ready";
  else if (last && daysSince! >= STALE_EXAM_DAYS && studying) reason = "stale";
  if (!reason) return null;
  const source = examSource(data, pack, track.id);
  const boson = !!source && /boson|exsim/i.test(source.name);
  return {
    reason,
    ...(daysSince !== undefined ? { daysSince } : {}),
    ...(source ? { source } : {}),
    boson,
    steps: boson ? BOSON_STEPS(source!.name) : OTHER_STEPS(source?.name ?? ""),
  };
}

/** One line for the AI coach. */
export function readinessLine(r: Readiness, check?: ReadinessCheck): string {
  const held = r.holdingBack.map((t) => `${t.subtopicId} (${Math.round(t.mastery)}%)`).join(", ");
  const last = check ? ` Last practice exam: predicted ${check.predicted}%, scored ${check.actual}%.` : "";
  return `Exam readiness estimate: ${r.pct}% ±${r.margin} (${BAND_TEXT[r.band]}, ${CERTAINTY_TEXT[r.certainty].toLowerCase()}). ` +
    `Holding it back most: ${held}.${last}`;
}
