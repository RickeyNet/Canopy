import { describe, expect, it } from "vitest";
import { reducer } from "../../src/core/data";
import { localDay } from "../../src/core/dates";
import {
  IDLE, advance, applyStep, nextBreakPrompt, pauseRound, plannedNotices, promptText, resumeRound, roundRecord, skipPhase, startRound, stopRound, todayTotals,
  type FocusTarget, type RoundEvent, type RoundState,
} from "../../src/core/focus";
import { computeStreak } from "../../src/core/streak";
import { totalXp } from "../../src/core/xp";
import type { AppData, BreakEvent, BreakKind, FocusSession } from "../../src/core/types";
import { TRACK, entry, mkData } from "./fixtures";

const settings = mkData().settings;
const T0 = Date.parse("2026-12-11T10:00:00.000Z");
/** ISO time m minutes after T0. */
const at = (m: number) => new Date(T0 + m * 60_000).toISOString();
const STUDY: FocusTarget = { kind: "study", trackId: TRACK, subtopicId: "2.8" };
const WORK: FocusTarget = { kind: "work", taskId: "t1" };

const start = (m: number, target = STUDY, from: RoundState = IDLE) => startRound(from, target, "s1", at(m), settings).state;
const sessionsOf = (events: RoundEvent[]) => events.flatMap((e) => (e.type === "focusEnded" ? [e.session] : []));

function session(endMin: number, minutes: number, over: Partial<FocusSession> = {}): FocusSession {
  return { id: `s${endMin}`, start: at(endMin - minutes), end: at(endMin), kind: "study", completed: true, ...over };
}
const brk = (m: number, exercise: BreakKind, result: BreakEvent["result"] = "done", reps = 1): BreakEvent => ({ at: at(m), exercise, reps, result });
const kinds = (breaks: BreakEvent[], focusSessions: FocusSession[] = [], s = settings, long = false) =>
  nextBreakPrompt({ breaks, focusSessions }, s, long).map((p) => p.exercise);

describe("focus round state machine", () => {
  it("starts a focus round that ends focusMin later, only from idle", () => {
    const s = start(0);
    expect(s).toEqual({ phase: "focus", done: 0, id: "s1", target: STUDY, startedAt: at(0), endsAt: at(25) });
    expect(startRound(s, WORK, "s2", at(1), settings)).toEqual({ state: s, events: [] });
  });

  it("does nothing before endsAt, then finishes the round, breaks and returns to idle", () => {
    const s = start(0);
    expect(advance(s, at(24.9), settings)).toEqual({ state: s, events: [] });
    const focusEnd = advance(s, at(25), settings);
    expect(focusEnd.state).toEqual({ phase: "break", done: 1, long: false, endsAt: at(30) });
    expect(focusEnd.events).toEqual([
      { type: "focusEnded", session: { id: "s1", start: at(0), end: at(25), kind: "study", trackId: TRACK, subtopicId: "2.8", completed: true } },
      { type: "breakStarted", at: at(25), long: false },
    ]);
    expect(advance(focusEnd.state, at(30), settings)).toEqual({
      state: { phase: "idle", done: 1 },
      events: [{ type: "breakEnded", at: at(30), round: 2 }],
    });
  });

  it("gives a long break after round 4, and again after round 8", () => {
    let s: RoundState = IDLE;
    const longs: boolean[] = [];
    for (let i = 0; i < 8; i++) {
      s = advance(start(i * 60, STUDY, s), at(i * 60 + 25), settings).state;
      if (s.phase !== "break") throw new Error("expected a break");
      longs.push(s.long);
      expect(s.endsAt).toBe(at(i * 60 + 25 + (s.long ? 15 : 5)));
      s = advance(s, at(i * 60 + 50), settings).state;
    }
    expect(longs).toEqual([false, false, false, true, false, false, false, true]);
  });

  it("a pause of 3 min moves endsAt by 3 min and adds no focus time", () => {
    const paused = pauseRound(start(0), at(10), settings).state;
    // Time passing while paused finishes nothing.
    expect(advance(paused, at(100), settings)).toEqual({ state: paused, events: [] });
    const resumed = resumeRound(paused, at(13), settings).state;
    expect(resumed).toEqual({ phase: "focus", done: 0, id: "s1", target: STUDY, startedAt: at(3), endsAt: at(28) });
    const [done] = sessionsOf(advance(resumed, at(28), settings).events);
    expect([done.start, done.end]).toEqual([at(3), at(28)]);
  });

  it("pauses and resumes a break too", () => {
    const brk = advance(start(0), at(25), settings).state;
    const resumed = resumeRound(pauseRound(brk, at(26), settings).state, at(29), settings).state;
    expect(resumed).toEqual({ phase: "break", done: 1, long: false, endsAt: at(33) });
  });

  it("completes a round that ended while the app was closed at endsAt", () => {
    const saved: RoundState = JSON.parse(JSON.stringify(start(0)));
    const { state, events } = advance(saved, at(600), settings);
    expect(state).toEqual({ phase: "idle", done: 1 });
    expect(sessionsOf(events)).toMatchObject([{ end: at(25), completed: true }]);
    expect(events.at(-1)).toEqual({ type: "breakEnded", at: at(30), round: 2 });
  });

  it("resumes a round that is still running after a restart", () => {
    const saved: RoundState = JSON.parse(JSON.stringify(start(0)));
    expect(advance(saved, at(12), settings)).toEqual({ state: saved, events: [] });
  });

  it("skipping focus starts a short break without counting or completing the round", () => {
    const { state, events } = skipPhase(start(0, STUDY, { phase: "idle", done: 3 }), at(10), settings);
    expect(state).toEqual({ phase: "break", done: 3, long: false, endsAt: at(15) });
    expect(sessionsOf(events)).toMatchObject([{ start: at(0), end: at(10), completed: false }]);
  });

  it("skipping a break returns to idle", () => {
    const brk = advance(start(0), at(25), settings).state;
    expect(skipPhase(brk, at(26), settings)).toEqual({ state: { phase: "idle", done: 1 }, events: [] });
  });

  it("stopping records the time focused up to the pause and keeps the round count", () => {
    const paused = pauseRound(start(0, WORK, { phase: "idle", done: 2 }), at(8), settings).state;
    const { state, events } = stopRound(paused, at(20), settings);
    expect(state).toEqual({ phase: "idle", done: 2 });
    expect(events).toEqual([{ type: "focusEnded", session: { id: "s1", start: at(0), end: at(8), kind: "work", taskId: "t1", completed: false } }]);
  });

  it("a click that arrives after the time ran out finishes the round instead", () => {
    const s = start(0);
    for (const act of [pauseRound, skipPhase, stopRound]) {
      expect(act(s, at(26), settings)).toEqual(advance(s, at(26), settings));
    }
  });
});

describe("break prompts", () => {
  it("rotates through the enabled exercises in order, with their reps", () => {
    expect(nextBreakPrompt({ breaks: [], focusSessions: [] }, settings)).toEqual([{ exercise: "pushups", reps: 15 }]);
    expect(kinds([brk(0, "pushups")])).toEqual(["dips"]);
    expect(kinds([brk(0, "pushups"), brk(30, "dips", "skipped")])).toEqual(["pullups"]);
    expect(kinds([brk(60, "pullups"), brk(30, "dips")])).toEqual(["pushups"]);
    // Water does not take a turn.
    expect(kinds([brk(0, "pushups"), brk(30, "water")])).toEqual(["dips"]);
  });

  it("skips disabled exercises, including the one done last", () => {
    const noDips = { ...settings, exercises: { ...settings.exercises, dips: { reps: 10, enabled: false } } };
    expect(kinds([brk(0, "pushups")], [], noDips)).toEqual(["pullups"]);
    expect(kinds([brk(0, "dips")], [], noDips)).toEqual(["pullups"]);
  });

  it("asks for water alone when every exercise is off", () => {
    const off = { reps: 5, enabled: false };
    expect(kinds([], [], { ...settings, exercises: { pushups: off, dips: off, pullups: off } })).toEqual(["water"]);
  });

  it("forces water in after 60 focus minutes without a water prompt", () => {
    const water = brk(0, "water");
    expect(kinds([water], [session(30, 25), session(60, 25)])).toEqual(["pushups"]);
    expect(kinds([water], [session(30, 25), session(60, 25), session(90, 10, { completed: false })])).toEqual(["pushups", "water"]);
    // A skipped water prompt restarts the count; rounds before it don't count.
    expect(kinds([water, brk(91, "water", "skipped")], [session(30, 25), session(60, 25), session(90, 25)])).toEqual(["pushups"]);
    expect(kinds([], [session(30, 30), session(60, 30)])).toEqual(["pushups", "water"]);
  });

  it("always includes water in a long break", () => {
    expect(nextBreakPrompt({ breaks: [brk(0, "water")], focusSessions: [] }, settings, true)).toEqual([
      { exercise: "pushups", reps: 15 },
      { exercise: "water", reps: 1 },
    ]);
  });
});

describe("today's totals", () => {
  it("sums completed study and work minutes, done reps and glasses for that day", () => {
    const day = localDay(at(0));
    const data = mkData({
      focusSessions: [
        session(30, 25),
        session(60, 25, { kind: "work" }),
        session(90, 25, { kind: "free" }),
        session(120, 10, { completed: false }),
        session(-2 * 24 * 60, 25),
      ],
      breaks: [brk(31, "pushups", "done", 15), brk(61, "pushups", "done", 12), brk(62, "dips", "skipped", 10), brk(63, "water"), brk(91, "water"), brk(-2 * 24 * 60, "pullups", "done", 5)],
    });
    expect(todayTotals(data, day)).toEqual({ studyMin: 25, workMin: 25, reps: { pushups: 27, dips: 0, pullups: 0 }, water: 2 });
  });
});

describe("finished rounds", () => {
  const today = localDay(at(25));
  const finished = (target: FocusTarget) => sessionsOf(advance(start(0, target), at(25), settings).events)[0];
  const apply = (d: AppData, s: FocusSession) => {
    const { session: rec, entry: e } = roundRecord(s, today);
    const withEntry = e ? reducer(d, { t: "addEntries", es: [e] }) : d;
    return reducer(withEntry, { t: "addFocusSession", session: rec });
  };
  const streak = (d: AppData) => computeStreak(d, today, () => false);

  it("a study round logs a read entry linked to its session", () => {
    const { session: rec, entry: e } = roundRecord(finished(STUDY), today);
    expect(e).toEqual({ id: "focus-s1", at: at(25), trackId: TRACK, type: "read", minutes: 25, subtopicIds: ["2.8"] });
    expect(rec.entryId).toBe("focus-s1");
  });

  it("a 25-min study round earns the same XP and streak as a hand-logged read entry", () => {
    const byHand = reducer(mkData(), { t: "addEntry", e: entry(at(25), "read", 25, { subtopicIds: ["2.8"] }) });
    const byRound = apply(mkData(), finished(STUDY));
    expect(totalXp(byRound)).toBe(totalXp(byHand));
    expect(totalXp(byRound)).toBeGreaterThan(0);
    expect(streak(byRound)).toEqual(streak(byHand));
    // Applying the same round twice must not pay twice.
    expect(apply(byRound, finished(STUDY))).toEqual(byRound);
  });

  it("work and free rounds add no XP and don't change the streak", () => {
    for (const target of [WORK, { kind: "free" } as const]) {
      const d = apply(mkData(), finished(target));
      expect(d.focusSessions).toHaveLength(1);
      expect(d.entries).toEqual([]);
      expect(totalXp(d)).toBe(totalXp(mkData()));
      expect(streak(d)).toEqual(streak(mkData()));
    }
  });

  it("an unfinished study round logs nothing", () => {
    const [stopped] = sessionsOf(stopRound(start(0), at(20), settings).events);
    expect(roundRecord(stopped, today)).toEqual({ session: stopped });
  });

  it("a round that ended more than a day ago is logged as backfill, like a late hand-logged entry", () => {
    expect(roundRecord(finished(STUDY), localDay(at(24 * 60))).entry?.backfill).toBeUndefined();
    expect(roundRecord(finished(STUDY), localDay(at(3 * 24 * 60))).entry?.backfill).toBe(true);
  });
});

describe("running the timer on saved data", () => {
  const today = localDay(at(25));
  const running = (m = 0, target = STUDY) => mkData({ focusRun: { state: start(m, target), prompt: [] } });
  const step = (d: AppData, m: number) => reducer(d, { t: "focusTimer", cmd: { do: "tick" }, now: at(m) });

  it("a finished study round saves its session, its log entry and the break prompt in one step", () => {
    const d = step(running(), 25);
    expect(d.focusRun).toEqual({ state: { phase: "break", done: 1, long: false, endsAt: at(30) }, prompt: [{ exercise: "pushups", reps: 15 }] });
    expect(d.focusSessions).toEqual([{ id: "s1", start: at(0), end: at(25), ...STUDY, completed: true, entryId: "focus-s1" }]);
    expect(d.entries).toEqual([{ id: "focus-s1", at: at(25), trackId: TRACK, type: "read", minutes: 25, subtopicIds: ["2.8"] }]);
    expect(totalXp(d)).toBe(totalXp(mkData({ entries: [entry(at(25), "read", 25, { subtopicIds: ["2.8"] })] })));
  });

  it("a tick that arrives twice changes nothing the second time; replaying a step can't pay twice", () => {
    const once = step(running(), 25);
    expect(step(once, 25)).toBe(once);
    const d = running();
    const s = advance(d.focusRun.state, at(25), settings);
    const twice = applyStep(applyStep(d, s, today), s, today);
    expect(twice.entries).toHaveLength(1);
    expect(twice.focusSessions).toHaveLength(1);
  });

  it("start, pause, resume, skip and stop run on the saved state", () => {
    let d = reducer(mkData(), { t: "focusTimer", cmd: { do: "start", target: WORK, id: "w1" }, now: at(0) });
    expect(d.focusRun.state).toMatchObject({ phase: "focus", id: "w1", endsAt: at(25) });
    d = reducer(d, { t: "focusTimer", cmd: { do: "pause" }, now: at(5) });
    d = reducer(d, { t: "focusTimer", cmd: { do: "resume" }, now: at(8) });
    expect(d.focusRun.state).toMatchObject({ endsAt: at(28) });
    d = reducer(d, { t: "focusTimer", cmd: { do: "skip" }, now: at(10) });
    expect(d.focusRun.state).toMatchObject({ phase: "break", done: 0, long: false });
    expect(d.focusSessions).toEqual([expect.objectContaining({ id: "w1", completed: false })]);
    d = reducer(d, { t: "focusTimer", cmd: { do: "stop" }, now: at(11) });
    expect(d.focusRun.state).toEqual({ phase: "idle", done: 0 });
  });

  it("a dev test round uses the lengths given with the command", () => {
    const short = { focusMin: 1, shortBreakMin: 1, longBreakMin: 1, roundsPerLong: 4 };
    let d = reducer(mkData(), { t: "focusTimer", cmd: { do: "start", target: STUDY, id: "t1" }, now: at(0), focus: short });
    d = reducer(d, { t: "focusTimer", cmd: { do: "tick" }, now: at(1), focus: short });
    expect(d.focusRun.state).toEqual({ phase: "break", done: 1, long: false, endsAt: at(2) });
    expect(d.entries).toEqual([expect.objectContaining({ minutes: 1, type: "read" })]);
  });

  it("Did it and Skip record one break per prompt item and clear the prompt", () => {
    const d = { ...step(running(), 25), focusRun: { state: IDLE, prompt: [{ exercise: "pushups" as const, reps: 15 }, { exercise: "water" as const, reps: 1 }] } };
    const done = reducer(d, { t: "answerPrompt", result: "done", at: at(27) });
    expect(done.breaks).toEqual([brk(27, "pushups", "done", 15), brk(27, "water", "done", 1)]);
    expect(done.focusRun.prompt).toEqual([]);
    expect(todayTotals(done, today).reps.pushups).toBe(15);
    expect(reducer(d, { t: "answerPrompt", result: "skipped", at: at(27) }).breaks.map((b) => b.result)).toEqual(["skipped", "skipped"]);
    expect(reducer(done, { t: "answerPrompt", result: "done", at: at(28) })).toBe(done);
  });

  it("a prompt left unanswered is skipped when the next break starts, so the rotation moves on", () => {
    let d = step(running(), 25);
    d = step(d, 30);
    d = reducer(d, { t: "focusTimer", cmd: { do: "start", target: STUDY, id: "s2" }, now: at(40) });
    d = step(d, 65);
    expect(d.breaks).toEqual([brk(65, "pushups", "skipped", 15)]);
    expect(d.focusRun.prompt.map((p) => p.exercise)).toEqual(["dips"]);
  });

  it("plans the break notification at endsAt and 'Back to it' when the break ends", () => {
    expect(plannedNotices(running(), at(1), settings)).toEqual([
      { id: "break-s1", at: at(25), title: "Break: 15 pushups", body: "Round 1 done. Short break, 5 min." },
      { id: `back-${at(30)}`, at: at(30), title: "Back to it: round 2", body: "Break's over. Start the next round in Skilltree when you're ready." },
    ]);
    const inBreak = step(running(), 25);
    expect(plannedNotices(inBreak, at(26), settings).map((n) => n.title)).toEqual(["Back to it: round 2"]);
    expect(plannedNotices(inBreak, at(31), settings)).toEqual([]);
  });

  it("plans nothing while idle or paused; the long-break notice asks for water too", () => {
    expect(plannedNotices(mkData(), at(0), settings)).toEqual([]);
    const paused = running();
    paused.focusRun = { ...paused.focusRun, state: pauseRound(paused.focusRun.state, at(3), settings).state };
    expect(plannedNotices(paused, at(4), settings)).toEqual([]);
    const fourth = mkData({ focusRun: { state: startRound({ phase: "idle", done: 3 }, WORK, "w4", at(0), settings).state, prompt: [] } });
    expect(plannedNotices(fourth, at(1), settings)[0]).toMatchObject({ title: "Break: 15 pushups + a glass of water", body: "Round 4 done. Long break, 15 min." });
  });

  it("writes prompts the way the notification shows them", () => {
    expect(promptText([{ exercise: "dips", reps: 10 }, { exercise: "water", reps: 2 }])).toBe("10 dips + 2 glasses of water");
  });
});
