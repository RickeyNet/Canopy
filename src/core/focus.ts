/** Focus and break rules: the round state machine, break prompts, today's totals and what a finished round logs. */
import { daysBetween, localDay } from "./dates";
import {
  EXERCISES,
  type AppData, type BreakPrompt, type Day, type EntryType, type Exercise, type FocusRun, type FocusSession, type FocusTarget,
  type LogEntry, type RoundState, type Settings,
} from "./types";

/** Water is forced into a break after this many focus minutes without a water prompt. */
export const WATER_EVERY_MIN = 60;

export type { BreakPrompt, FocusRun, FocusTarget, RoundState };

export const IDLE: RoundState = { phase: "idle", done: 0 };

export type RoundEvent =
  /** A focus phase is over; `session.completed` is false when it was skipped or stopped. */
  | { type: "focusEnded"; session: FocusSession }
  | { type: "breakStarted"; at: string; long: boolean }
  /** A break ran out. `round` is the number of the round to start next. */
  | { type: "breakEnded"; at: string; round: number };

export interface Step {
  state: RoundState;
  events: RoundEvent[];
}

const MIN_MS = 60_000;
const shift = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();
const only = (state: RoundState): Step => ({ state, events: [] });

function sessionOf(s: Extract<RoundState, { phase: "focus" }>, end: string, completed: boolean): FocusSession {
  return { id: s.id, start: s.startedAt, end, ...s.target, completed };
}

/**
 * Apply every phase that has run out by `now`. Call it on each tick and on the saved state after a restart:
 * a phase that ended while the app was closed finishes at its endsAt, not at `now`.
 */
export function advance(state: RoundState, now: string, settings: Settings): Step {
  if (state.phase === "idle" || state.pausedAt !== undefined || Date.parse(now) < Date.parse(state.endsAt)) return only(state);
  const at = state.endsAt;
  if (state.phase === "break") {
    return { state: { phase: "idle", done: state.done }, events: [{ type: "breakEnded", at, round: state.done + 1 }] };
  }
  const { focus } = settings;
  const done = state.done + 1;
  const long = done % focus.roundsPerLong === 0;
  const endsAt = shift(at, (long ? focus.longBreakMin : focus.shortBreakMin) * MIN_MS);
  const next = advance({ phase: "break", done, long, endsAt }, now, settings);
  return {
    state: next.state,
    events: [{ type: "focusEnded", session: sessionOf(state, at, true) }, { type: "breakStarted", at, long }, ...next.events],
  };
}

/**
 * The user's clicks. If the time ran out before the click landed, the click was aimed at a phase that
 * is over, so only the advance happens.
 */
function act(state: RoundState, now: string, settings: Settings, fn: (s: RoundState) => Step): Step {
  const due = advance(state, now, settings);
  return due.events.length ? due : fn(state);
}

/** `id` becomes the session id. Ignored unless idle. */
export function startRound(state: RoundState, target: FocusTarget, id: string, now: string, settings: Settings): Step {
  return act(state, now, settings, (s) =>
    only(s.phase !== "idle" ? s : {
      phase: "focus", done: s.done, id, target, startedAt: now, endsAt: shift(now, settings.focus.focusMin * MIN_MS),
    }));
}

export function pauseRound(state: RoundState, now: string, settings: Settings): Step {
  return act(state, now, settings, (s) => only(s.phase === "idle" || s.pausedAt !== undefined ? s : { ...s, pausedAt: now }));
}

export function resumeRound(state: RoundState, now: string, settings: Settings): Step {
  return act(state, now, settings, (s) => {
    if (s.phase === "idle" || s.pausedAt === undefined) return only(s);
    const { pausedAt, ...rest } = s;
    const ms = Date.parse(now) - Date.parse(pausedAt);
    const endsAt = shift(rest.endsAt, ms);
    return only(rest.phase === "focus" ? { ...rest, startedAt: shift(rest.startedAt, ms), endsAt } : { ...rest, endsAt });
  });
}

/** Skip focus: a short break, and the round doesn't count. Skip a break: back to idle. */
export function skipPhase(state: RoundState, now: string, settings: Settings): Step {
  return act(state, now, settings, (s) => {
    if (s.phase === "idle") return only(s);
    if (s.phase === "break") return only({ phase: "idle", done: s.done });
    const endsAt = shift(now, settings.focus.shortBreakMin * MIN_MS);
    return {
      state: { phase: "break", done: s.done, long: false, endsAt },
      events: [{ type: "focusEnded", session: sessionOf(s, s.pausedAt ?? now, false) }, { type: "breakStarted", at: now, long: false }],
    };
  });
}

export function stopRound(state: RoundState, now: string, settings: Settings): Step {
  return act(state, now, settings, (s) => ({
    state: { phase: "idle", done: s.done },
    events: s.phase === "focus" ? [{ type: "focusEnded", session: sessionOf(s, s.pausedAt ?? now, false) }] : [],
  }));
}

/** Whole minutes focused in a session (pauses are already left out of start..end). */
export function sessionMinutes(s: FocusSession): number {
  return Math.max(0, Math.round((Date.parse(s.end) - Date.parse(s.start)) / MIN_MS));
}

/**
 * What the next break asks for: the enabled exercise after the last one answered (done or skipped),
 * plus water on a long break or after WATER_EVERY_MIN focus minutes without a water prompt.
 * Record the round's session before asking, so its minutes count towards water.
 */
export function nextBreakPrompt(
  history: Pick<AppData, "breaks" | "focusSessions">, settings: Settings, long = false,
): BreakPrompt[] {
  let lastExercise: { exercise: Exercise; t: number } | undefined;
  let lastWater = -Infinity;
  for (const b of history.breaks) {
    const t = Date.parse(b.at);
    if (b.exercise === "water") lastWater = Math.max(lastWater, t);
    else if (!lastExercise || t >= lastExercise.t) lastExercise = { exercise: b.exercise, t };
  }

  const from = lastExercise ? EXERCISES.indexOf(lastExercise.exercise) + 1 : 0;
  const next = EXERCISES.map((_, i) => EXERCISES[(from + i) % EXERCISES.length]).find((e) => settings.exercises[e].enabled);
  const out: BreakPrompt[] = next ? [{ exercise: next, reps: settings.exercises[next].reps }] : [];

  const dry = history.focusSessions.reduce((sum, s) => (Date.parse(s.end) > lastWater ? sum + sessionMinutes(s) : sum), 0);
  if (long || !next || dry >= WATER_EVERY_MIN) out.push({ exercise: "water", reps: 1 });
  return out;
}

export interface TodayTotals {
  studyMin: number;
  workMin: number;
  reps: Record<Exercise, number>;
  water: number;
}

/** Minutes of completed rounds, and reps and glasses of the breaks done, on one local day. */
export function todayTotals(data: Pick<AppData, "breaks" | "focusSessions">, today: Day): TodayTotals {
  const out: TodayTotals = { studyMin: 0, workMin: 0, reps: { pushups: 0, dips: 0, pullups: 0 }, water: 0 };
  for (const s of data.focusSessions) {
    if (!s.completed || localDay(s.end) !== today) continue;
    if (s.kind === "study") out.studyMin += sessionMinutes(s);
    else if (s.kind === "work") out.workMin += sessionMinutes(s);
  }
  for (const b of data.breaks) {
    if (b.result !== "done" || localDay(b.at) !== today) continue;
    if (b.exercise === "water") out.water += b.reps;
    else out.reps[b.exercise] += b.reps;
  }
  return out;
}

/**
 * What to save for an ended round. A completed study round also gets a normal log entry, so XP and streak
 * follow the usual rules; work, free and unfinished rounds get none. The entry id comes from the session id:
 * save it with `addEntries`, which replaces by id, so a round applied twice can't pay twice.
 */
export function roundRecord(session: FocusSession, today: Day, type: EntryType = "read"): { session: FocusSession; entry?: LogEntry } {
  const { kind, completed, trackId, subtopicId } = session;
  const minutes = sessionMinutes(session);
  if (kind !== "study" || !completed || !trackId || !subtopicId || minutes <= 0) return { session };
  const entry: LogEntry = {
    id: `focus-${session.id}`,
    at: session.end,
    trackId,
    type,
    minutes,
    subtopicIds: [subtopicId],
    // Same line LogModal draws: older than yesterday counts for XP but not for streaks or quests.
    ...(daysBetween(localDay(session.end), today) > 1 ? { backfill: true } : {}),
  };
  return { session: { ...session, entryId: entry.id }, entry };
}

/**
 * Save what a step did: an ended round becomes a session (and a study round its log entry, replaced by id so a
 * replay can't pay twice); a break that starts asks for the next prompt. A prompt still unanswered when the next
 * break starts is recorded as skipped, so the rotation moves on. `today` is the local day of the step.
 */
export function applyStep(d: AppData, step: Step, today: Day): AppData {
  let out = d;
  for (const ev of step.events) {
    if (ev.type === "focusEnded") {
      const rec = roundRecord(ev.session, today);
      const entries = rec.entry ? [...out.entries.filter((e) => e.id !== rec.entry!.id), rec.entry] : out.entries;
      const others = out.focusSessions.filter((s) => s.id !== rec.session.id);
      out = { ...out, entries, focusSessions: [...others, rec.session] };
    } else if (ev.type === "breakStarted") {
      const left = out.focusRun.prompt.map((p) => ({ at: ev.at, exercise: p.exercise, reps: p.reps, result: "skipped" as const }));
      out = { ...out, breaks: [...out.breaks, ...left] };
      out = { ...out, focusRun: { ...out.focusRun, prompt: nextBreakPrompt(out, out.settings, ev.long) } };
    }
  }
  return { ...out, focusRun: { ...out.focusRun, state: step.state } };
}

/** What the user (or the clock, with "tick") does to the timer. */
export type FocusCommand =
  | { do: "start"; target: FocusTarget; id: string }
  | { do: "pause" } | { do: "resume" } | { do: "skip" } | { do: "stop" } | { do: "tick" };

/**
 * Run a command on the saved timer and save what it did. It reads the state it is given, never a copy from an
 * earlier render, so a tick that arrives twice does nothing the second time. `settings` are the timer settings
 * in effect (normally `d.settings`).
 */
export function runCommand(d: AppData, cmd: FocusCommand, now: string, settings: Settings = d.settings): AppData {
  const s = d.focusRun.state;
  const step =
    cmd.do === "start" ? startRound(s, cmd.target, cmd.id, now, settings)
    : cmd.do === "pause" ? pauseRound(s, now, settings)
    : cmd.do === "resume" ? resumeRound(s, now, settings)
    : cmd.do === "skip" ? skipPhase(s, now, settings)
    : cmd.do === "stop" ? stopRound(s, now, settings)
    : advance(s, now, settings);
  if (!step.events.length && step.state === s) return d;
  return applyStep(d, step, localDay(now));
}

/** Did it / Skip on the break prompt: one break event per item, then the prompt clears. */
export function answerPrompt(d: AppData, result: "done" | "skipped", at: string): AppData {
  if (!d.focusRun.prompt.length) return d;
  const answered = d.focusRun.prompt.map((p) => ({ at, exercise: p.exercise, reps: p.reps, result }));
  return { ...d, breaks: [...d.breaks, ...answered], focusRun: { ...d.focusRun, prompt: [] } };
}

/** "15 pushups + a glass of water". */
export function promptText(prompt: BreakPrompt[]): string {
  return prompt
    .map((p) => (p.exercise === "water" ? (p.reps === 1 ? "a glass of water" : `${p.reps} glasses of water`) : `${p.reps} ${p.exercise}`))
    .join(" + ");
}

/** A notification the native timer shows at `at`. `id` is stable, so rescheduling never shows one twice. */
export interface Notice {
  id: string;
  at: string;
  title: string;
  body: string;
}

/**
 * The notifications still ahead for the running timer: the break prompt when focus ends (worked out now from the
 * same rules the round will use) and "Back to it" when the break ends. Nothing while idle or paused.
 * `settings` are the timer settings in effect.
 */
export function plannedNotices(d: AppData, now: string, settings: Settings): Notice[] {
  const s = d.focusRun.state;
  if (s.phase === "idle" || s.pausedAt !== undefined) return [];
  const out: Notice[] = [];
  let state: RoundState = s;
  if (s.phase === "focus") {
    const step = advance(s, s.endsAt, settings);
    const after = applyStep(d, step, localDay(s.endsAt));
    state = step.state;
    if (state.phase === "break") {
      const min = state.long ? settings.focus.longBreakMin : settings.focus.shortBreakMin;
      out.push({
        id: `break-${s.id}`,
        at: s.endsAt,
        title: `Break: ${promptText(after.focusRun.prompt)}`,
        body: `Round ${state.done} done. ${state.long ? "Long" : "Short"} break, ${min} min.`,
      });
    }
  }
  if (state.phase === "break") {
    out.push({
      id: `back-${state.endsAt}`,
      at: state.endsAt,
      title: `Back to it: round ${state.done + 1}`,
      body: "Break's over. Start the next round in Skilltree when you're ready.",
    });
  }
  return out.filter((n) => Date.parse(n.at) > Date.parse(now));
}
