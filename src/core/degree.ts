/**
 * College degrees (WGU first): progress, terms, on-time pace, program comparison and switching. Everything here is
 * derived from a `DegreeTrack` and its `DegreePack`, never stored. Pure: no Tauri, no React.
 */
import { addDays, addMonths, daysBetween } from "./dates";
import { findPack } from "./packs";
import { findDegree } from "./packs/degrees";
import {
  isCertPack,
  type AppData, type Day, type DegreeCourse, type DegreeCourseState, type DegreeCourseStatus, type DegreePack, type DegreeTerm,
  type DegreeTrack,
} from "./types";

/** A WGU term is six months long (program guide, "Program Mentor and Term"). */
export const TERM_MONTHS = 6;
/** WGU undergraduates enroll in at least 12 CUs a term (program guide, "Standard Path"). */
export const MIN_TERM_CUS = 12;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v: unknown): v is Day => typeof v === "string" && DAY_RE.test(v);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** A degree track with its program. */
export interface StudiedDegree {
  track: DegreeTrack;
  pack: DegreePack;
}

/** The degree track being pursued (`profile.degreeId`) and its program, or undefined. */
export function activeDegree(data: AppData): StudiedDegree | undefined {
  const track = data.degrees.find((t) => t.id === data.profile.degreeId);
  const pack = track && findDegree(track.packId, data.customDegrees);
  return track && pack ? { track, pack } : undefined;
}

/** Every degree track with a known program, in the order they were made. */
export function degreeTracks(data: AppData): StudiedDegree[] {
  return data.degrees.flatMap((track) => {
    const pack = findDegree(track.packId, data.customDegrees);
    return pack ? [{ track, pack }] : [];
  });
}

export function statusOf(track: DegreeTrack, code: string): DegreeCourseStatus {
  return track.courses[code]?.status ?? "not-started";
}

/** Passed or transferred: the course counts toward the degree. */
export const isDone = (s: DegreeCourseStatus | undefined) => s === "passed" || s === "transferred";

export interface DegreeProgress {
  totalCUs: number;
  doneCUs: number;
  remainingCUs: number;
  /** Whole percent of CUs done. */
  percent: number;
  passed: number;
  transferred: number;
  inProgress: number;
  courses: number;
}

/** CUs done (passed or transferred), remaining and percent; courses by status. */
export function degreeProgress(pack: DegreePack, track: DegreeTrack): DegreeProgress {
  let doneCUs = 0;
  const n = { passed: 0, transferred: 0, inProgress: 0 };
  for (const c of pack.courses) {
    const s = statusOf(track, c.code);
    if (isDone(s)) doneCUs += c.cus;
    if (s === "passed") n.passed++;
    else if (s === "transferred") n.transferred++;
    else if (s === "in-progress") n.inProgress++;
  }
  const totalCUs = pack.totalCUs;
  return {
    totalCUs, doneCUs, remainingCUs: Math.max(0, totalCUs - doneCUs),
    percent: totalCUs ? Math.round((doneCUs / totalCUs) * 100) : 0, ...n, courses: pack.courses.length,
  };
}

/** Last day of a term: the day before `start` + six months. */
export const termEnd = (term: DegreeTerm): Day => addDays(addMonths(term.start, TERM_MONTHS), -1);

/** Terms in start order. */
export const sortedTerms = (track: DegreeTrack): DegreeTerm[] => [...track.terms].sort((a, b) => a.start.localeCompare(b.start));

/** The term `today` falls in (the latest-starting one if terms overlap), or undefined. */
export function currentTerm(track: DegreeTrack, today: Day): DegreeTerm | undefined {
  return sortedTerms(track).filter((t) => t.start <= today && today <= termEnd(t)).pop();
}

/** The next start day after the last term ends (a new term follows the last one), or `today` with no terms. */
export function nextTermStart(track: DegreeTrack, today: Day): Day {
  const last = sortedTerms(track).pop();
  return last ? addMonths(last.start, TERM_MONTHS) : today;
}

export interface TermProgress {
  term: DegreeTerm;
  /** 1-based, in start order. */
  number: number;
  end: Day;
  /** Days left in the term from `today`, 0 once it has ended. */
  daysLeft: number;
  enrolledCUs: number;
  doneCUs: number;
  percent: number;
  courses: { course: DegreeCourse; status: DegreeCourseStatus }[];
}

/** One term's enrolled courses, CUs enrolled and done (passed or transferred), and days left. */
export function termProgress(pack: DegreePack, track: DegreeTrack, term: DegreeTerm, today: Day): TermProgress {
  const courses = term.courses.flatMap((code) => {
    const course = pack.courses.find((c) => c.code === code);
    return course ? [{ course, status: statusOf(track, code) }] : [];
  });
  const enrolledCUs = courses.reduce((s, c) => s + c.course.cus, 0);
  const doneCUs = courses.reduce((s, c) => s + (isDone(c.status) ? c.course.cus : 0), 0);
  const end = termEnd(term);
  return {
    term, number: sortedTerms(track).findIndex((t) => t.id === term.id) + 1, end,
    daysLeft: Math.max(0, daysBetween(today, end) + 1),
    enrolledCUs, doneCUs, percent: enrolledCUs ? Math.round((doneCUs / enrolledCUs) * 100) : 0, courses,
  };
}

/**
 * The course to work on next: in the current term, one in progress, else its first not started; outside a term (or
 * with the term's courses done), any course in progress, else the first not started in the guide's order.
 */
export function nextCourse(pack: DegreePack, track: DegreeTrack, today: Day): DegreeCourse | undefined {
  const term = currentTerm(track, today);
  const inTerm = term ? pack.courses.filter((c) => term.courses.includes(c.code)) : [];
  const pick = (list: DegreeCourse[]) =>
    list.find((c) => statusOf(track, c.code) === "in-progress") ?? list.find((c) => statusOf(track, c.code) === "not-started");
  return pick(inTerm) ?? pick(pack.courses);
}

export type PaceStatus = "no-target" | "done" | "target-passed" | "no-term" | "on-track" | "behind";

export interface DegreePace {
  status: PaceStatus;
  remainingCUs: number;
  /** Terms from the current one (or from today) up to the target date, at least 1. */
  termsLeft?: number;
  /** CUs to finish each term to graduate by the target date (rounded up). */
  perTerm?: number;
  /** CUs enrolled in the current term. */
  currentCUs?: number;
}

/**
 * On-time pace: CUs to finish each term to graduate by `track.targetDate`. Terms are counted from the current term's
 * start (or from today between terms): every six-month start before the target is one term. "on-track" when the
 * current term's enrolled CUs reach that number (and WGU's 12-CU minimum is a separate note in the UI).
 */
export function degreePace(pack: DegreePack, track: DegreeTrack, today: Day): DegreePace {
  const { remainingCUs } = degreeProgress(pack, track);
  if (remainingCUs === 0) return { status: "done", remainingCUs };
  if (!track.targetDate) return { status: "no-target", remainingCUs };
  if (track.targetDate < today) return { status: "target-passed", remainingCUs };
  const term = currentTerm(track, today);
  const anchor = term?.start ?? today;
  let termsLeft = 0;
  while (addMonths(anchor, TERM_MONTHS * termsLeft) < track.targetDate) termsLeft++;
  termsLeft = Math.max(1, termsLeft);
  // CUs already finished in the current term still count toward this term's share.
  const doneNow = term ? termProgress(pack, track, term, today).doneCUs : 0;
  const perTerm = Math.ceil((remainingCUs + doneNow) / termsLeft);
  if (!term) return { status: "no-term", remainingCUs, termsLeft, perTerm };
  const currentCUs = termProgress(pack, track, term, today).enrolledCUs;
  return { status: currentCUs >= perTerm ? "on-track" : "behind", remainingCUs, termsLeft, perTerm, currentCUs };
}

// ---- Changing programs ----

const sameCode = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The course of `to` that is the same course: the same code first, then exactly the same title. */
export function matchCourse(course: DegreeCourse, to: DegreePack): DegreeCourse | undefined {
  return to.courses.find((c) => sameCode(c.code, course.code)) ?? to.courses.find((c) => c.title === course.title);
}

export interface CarryOver {
  to: DegreePack;
  /** Done courses of the old program and the course each counts as in the new one. */
  carried: { from: DegreeCourse; to: DegreeCourse; state: DegreeCourseState; by: "code" | "title" }[];
  /** Done courses of the old program the new one has no place for. */
  dropped: DegreeCourse[];
  /** CUs the carried courses are worth in the new program. */
  carriedCUs: number;
  /** Courses of the new program still to do, in its guide's order. */
  remaining: DegreeCourse[];
  remainingCUs: number;
  /** Whole percent of the new program done on arrival. */
  percent: number;
}

/**
 * What the courses done (passed or transferred) in one program are worth in another: each matched by course code,
 * then by exact title, each new course taken once. Courses in progress don't carry.
 */
export function carryOver(from: DegreePack, track: DegreeTrack, to: DegreePack): CarryOver {
  const carried: CarryOver["carried"] = [];
  const dropped: DegreeCourse[] = [];
  const taken = new Set<string>();
  for (const course of from.courses) {
    const state = track.courses[course.code];
    if (!state || !isDone(state.status)) continue;
    const byCode = to.courses.find((c) => sameCode(c.code, course.code) && !taken.has(c.code));
    const match = byCode ?? to.courses.find((c) => c.title === course.title && !taken.has(c.code));
    if (!match) { dropped.push(course); continue; }
    taken.add(match.code);
    carried.push({ from: course, to: match, state, by: byCode ? "code" : "title" });
  }
  const carriedCUs = carried.reduce((s, c) => s + c.to.cus, 0);
  const remaining = to.courses.filter((c) => !taken.has(c.code));
  return {
    to, carried, dropped, carriedCUs, remaining,
    remainingCUs: Math.max(0, to.totalCUs - carriedCUs),
    percent: to.totalCUs ? Math.round((carriedCUs / to.totalCUs) * 100) : 0,
  };
}

/** The carried states keyed by the new program's codes; `via` names the course's first code when it changed. */
function carriedStates(c: CarryOver): Record<string, DegreeCourseState> {
  return Object.fromEntries(c.carried.map(({ from, to, state }) => {
    const root = state.via ?? from.code;
    const { via: _v, ...rest } = state;
    return [to.code, { ...rest, ...(sameCode(root, to.code) ? {} : { via: root }) }];
  }));
}

/** A free degree track id: the program's id, suffixed if taken. */
function freeDegreeId(data: AppData, packId: string): string {
  let id = packId;
  for (let n = 2; data.degrees.some((t) => t.id === id); n++) id = `${packId}-${n}`;
  return id;
}

// ---- Changes (the reducer's degree actions) ----

/** A known course state, or null to set the course back to not started. Passed needs no day, but keeps a valid one. */
function cleanState(state: DegreeCourseState | null): DegreeCourseState | null {
  if (!state || !["in-progress", "passed", "transferred"].includes(state.status)) return null;
  return {
    status: state.status,
    ...(state.status !== "in-progress" && isDay(state.on) ? { on: state.on } : {}),
    ...(state.status !== "in-progress" && typeof state.via === "string" && state.via ? { via: state.via } : {}),
  };
}

/**
 * Pursue a degree program: its track (made once, nothing pre-filled) becomes `profile.degreeId`. `courses` sets the
 * given courses' states (onboarding's ticks); courses not named keep theirs.
 */
export function startDegree(data: AppData, packId: string, courses: Record<string, DegreeCourseState> = {}, targetDate?: Day): AppData {
  const pack = findDegree(packId, data.customDegrees);
  if (!pack) return data;
  const found = data.degrees.find((t) => t.packId === packId);
  const base: DegreeTrack = found ?? { id: freeDegreeId(data, packId), packId, courses: {}, terms: [] };
  const set = Object.fromEntries(Object.entries(courses).flatMap(([code, s]) => {
    const clean = pack.courses.some((c) => c.code === code) ? cleanState(s) : null;
    return clean ? [[code, clean]] : [];
  }));
  const track: DegreeTrack = { ...base, courses: { ...base.courses, ...set }, ...(isDay(targetDate) ? { targetDate } : {}) };
  return {
    ...data,
    degrees: found ? data.degrees.map((t) => (t.id === track.id ? track : t)) : [...data.degrees, track],
    profile: { ...data.profile, degreeId: track.id },
  };
}

function withDegree(data: AppData, trackId: string, change: (t: DegreeTrack, p: DegreePack) => DegreeTrack): AppData {
  const track = data.degrees.find((t) => t.id === trackId);
  const pack = track && findDegree(track.packId, data.customDegrees);
  if (!track || !pack) return data;
  return { ...data, degrees: data.degrees.map((t) => (t.id === trackId ? change(t, pack) : t)) };
}

/** Set one course's state (null: not started). Never touches earned certs: the UI offers `setEarned` separately. */
export function setCourseState(data: AppData, trackId: string, code: string, state: DegreeCourseState | null): AppData {
  return withDegree(data, trackId, (t, p) => {
    if (!p.courses.some((c) => c.code === code)) return t;
    const { [code]: _old, ...rest } = t.courses;
    const clean = cleanState(state);
    return { ...t, courses: clean ? { ...rest, [code]: clean } : rest };
  });
}

/** Add or replace a term (by id). Unknown or repeated course codes are dropped; a bad start day is ignored. */
export function upsertTerm(data: AppData, trackId: string, term: DegreeTerm): AppData {
  if (!isDay(term.start) || typeof term.id !== "string" || !term.id) return data;
  return withDegree(data, trackId, (t, p) => {
    const courses = [...new Set(term.courses)].filter((code) => p.courses.some((c) => c.code === code));
    const clean = { id: term.id, start: term.start, courses };
    return { ...t, terms: t.terms.some((x) => x.id === term.id) ? t.terms.map((x) => (x.id === term.id ? clean : x)) : [...t.terms, clean] };
  });
}

export function deleteTerm(data: AppData, trackId: string, termId: string): AppData {
  return withDegree(data, trackId, (t) => ({ ...t, terms: t.terms.filter((x) => x.id !== termId) }));
}

/** The target graduation day; undefined clears it. */
export function setTargetDate(data: AppData, trackId: string, targetDate?: Day): AppData {
  return withDegree(data, trackId, ({ targetDate: _old, ...t }) => (isDay(targetDate) ? { ...t, targetDate } : t));
}

/**
 * Switch programs: the new program's track gets every course that carries over (`carryOver`) with its state and day,
 * the terms with every enrolled course the new program has (matched the same way), and the target date; it becomes the pursued degree. The old track is kept as it
 * is. A track the new program already has keeps its own states and only gains carried courses it lacks.
 */
export function switchDegree(data: AppData, fromTrackId: string, toPackId: string): AppData {
  const from = data.degrees.find((t) => t.id === fromTrackId);
  const fromPack = from && findDegree(from.packId, data.customDegrees);
  const toPack = findDegree(toPackId, data.customDegrees);
  if (!from || !fromPack || !toPack || from.packId === toPackId) return data;
  const carry = carryOver(fromPack, from, toPack);
  const moved = carriedStates(carry);
  // Terms keep every enrolled course the new program has (done or not); only done courses carry their state.
  const termCode = (code: string) => {
    const course = fromPack.courses.find((c) => c.code === code);
    return carry.carried.find((c) => c.from.code === code)?.to.code ?? (course && matchCourse(course, toPack)?.code);
  };
  const found = data.degrees.find((t) => t.packId === toPackId);
  const track: DegreeTrack = found
    ? { ...found, courses: { ...moved, ...found.courses } }
    : {
      id: freeDegreeId(data, toPackId), packId: toPackId, courses: moved, switchedFrom: from.id,
      terms: from.terms.map((term) => ({ ...term, courses: [...new Set(term.courses.flatMap((code) => termCode(code) ?? []))] })),
      ...(from.targetDate ? { targetDate: from.targetDate } : {}),
    };
  return {
    ...data,
    degrees: found ? data.degrees.map((t) => (t.id === track.id ? track : t)) : [...data.degrees, track],
    profile: { ...data.profile, degreeId: track.id },
  };
}

/** Pursue another kept degree track, or none (undefined). Nothing is deleted. */
export function setActiveDegree(data: AppData, trackId?: string): AppData {
  const { degreeId: _old, ...profile } = data.profile;
  if (trackId === undefined) return { ...data, profile };
  return data.degrees.some((t) => t.id === trackId) ? { ...data, profile: { ...profile, degreeId: trackId } } : data;
}

// ---- Certs inside courses ----

/**
 * The bundled or imported cert packs a passed course's guide names (a CompTIA cert inside a WGU course) that aren't
 * earned yet. The UI offers to mark them earned; nothing marks them on its own.
 */
export function certOffers(data: AppData, course: DegreeCourse): string[] {
  const earned = new Set(data.profile.earned.map((e) => e.packId));
  return (course.cert?.packIds ?? []).filter((id) => {
    const p = findPack(id, data.customPacks);
    return !!p && isCertPack(p) && !earned.has(id);
  });
}

// ---- Saved data ----

/**
 * Valid degree tracks from a saved file: a known program, unique ids. Bad course states, days and terms are dropped
 * or repaired, never the track (it holds the user's history).
 */
export function degreeTracksOf(v: unknown, custom: DegreePack[]): DegreeTrack[] {
  const out: DegreeTrack[] = [];
  for (const raw of Array.isArray(v) ? v : []) {
    if (!obj(raw) || typeof raw.id !== "string" || !raw.id || out.some((t) => t.id === raw.id)) continue;
    const pack = typeof raw.packId === "string" ? findDegree(raw.packId, custom) : undefined;
    if (!pack) continue;
    const codes = new Set(pack.courses.map((c) => c.code));
    const courses = obj(raw.courses)
      ? Object.fromEntries(Object.entries(raw.courses).flatMap(([code, s]) => {
        const clean = codes.has(code) && obj(s) ? cleanState(s as unknown as DegreeCourseState) : null;
        return clean ? [[code, clean]] : [];
      }))
      : {};
    const terms = (Array.isArray(raw.terms) ? raw.terms : []).flatMap((t: unknown): DegreeTerm[] => {
      if (!obj(t) || typeof t.id !== "string" || !t.id || !isDay(t.start)) return [];
      const list = Array.isArray(t.courses) ? t.courses.filter((c): c is string => typeof c === "string" && codes.has(c)) : [];
      return [{ id: t.id, start: t.start, courses: [...new Set(list)] }];
    }).filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i);
    out.push({
      id: raw.id, packId: pack.id, courses, terms,
      ...(isDay(raw.targetDate) ? { targetDate: raw.targetDate } : {}),
      ...(typeof raw.switchedFrom === "string" && raw.switchedFrom ? { switchedFrom: raw.switchedFrom } : {}),
    });
  }
  return out;
}
