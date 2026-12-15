import { useEffect, useRef, useState } from "react";
import { promptText, type FocusCommand } from "../../core/focus";
import { newId } from "../../core/data";
import { ensureNotifyPermission } from "../../platform/notify";
import { timerFocus } from "../focusRunner";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";

/** Minutes and seconds left, as 05:00. */
export const clock = (ms: number) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
};

/**
 * The focus timer in one line, for places that cover the Focus screen (the practice test). It drives the same
 * timer as Focus: a round running there shows here, and the other way round. A round started here is for
 * "Nothing in particular": it counts towards today's focus time, and the test logs its own study minutes, so the
 * same time never pays XP twice.
 */
export function FocusMini() {
  const { data } = useApp();
  const run = useCelebrate();
  const { state, prompt } = data.focusRun;
  const focus = data.settings.focus;

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (state.phase === "idle") return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state.phase]);

  // A clicked button that goes away (Start becomes Pause, a break prompt is answered) would leave the keyboard
  // outside the dialog, where the test's keys don't reach: keep it on the timer.
  const box = useRef<HTMLDivElement>(null);
  const paused = state.phase !== "idle" && state.pausedAt !== undefined;
  useEffect(() => {
    const el = document.activeElement;
    if (!el || el === document.body || !el.isConnected) box.current?.querySelector<HTMLElement>("button")?.focus();
  }, [state.phase, paused, prompt.length]);

  const send = (cmd: FocusCommand) => run({ t: "focusTimer", cmd, now: new Date().toISOString(), focus: timerFocus() });

  if (state.phase === "idle") {
    return (
      <div className="focus-mini" ref={box}>
        <button className="btn" onClick={() => {
          send({ do: "start", target: { kind: "free" }, id: newId() });
          // The reminder at the round's end needs it; the timer runs either way.
          ensureNotifyPermission().catch(() => {});
        }}
          title={`A ${focus.focusMin}-minute focus round. It counts towards today's focus time; the test logs its own study time.`}>
          Start {focus.focusMin}-min focus round
        </button>
      </div>
    );
  }

  const left = Date.parse(state.endsAt) - (state.pausedAt ? Date.parse(state.pausedAt) : now);
  const phaseText = state.phase === "focus" ? "Focus" : state.long ? "Long break" : "Short break";
  return (
    <div className="focus-mini" role="group" aria-label="Focus timer" ref={box}>
      <span className={`pill ${state.phase}`}>{paused ? "Paused" : phaseText}</span>
      <span className="mono num" role="timer" aria-label={`${phaseText}, ${clock(left)} left`}>{clock(left)}</span>
      <button className="btn small" onClick={() => send({ do: paused ? "resume" : "pause" })}>{paused ? "Resume" : "Pause"}</button>
      <button className="btn small" onClick={() => send({ do: "skip" })}>{state.phase === "focus" ? "Skip to break" : "Skip break"}</button>
      <button className="btn small" onClick={() => send({ do: "stop" })}>Stop timer</button>
      {/* The exercise for this break; one left from an earlier break waits on the Focus screen. */}
      {state.phase === "break" && prompt.length > 0 && (
        <span className="focus-mini-prompt" role="status">
          <span>Break: {promptText(prompt)}</span>
          <button className="btn small" onClick={() => run({ t: "answerPrompt", result: "done", at: new Date().toISOString() })}>Did it</button>
          <button className="btn small" onClick={() => run({ t: "answerPrompt", result: "skipped", at: new Date().toISOString() })}>Skip</button>
        </span>
      )}
    </div>
  );
}
