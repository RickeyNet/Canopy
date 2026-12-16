import { useEffect, useMemo } from "react";
import { plannedNotices } from "../core/focus";
import type { FocusSettings, Settings } from "../core/types";
import { scheduleNotices } from "../platform/notify";
import { useApp } from "./state";
import { useCelebrate } from "./useCelebrate";

/** Dev builds only: 1-minute rounds and breaks, to check notifications without waiting 25 minutes. */
let testLengths: FocusSettings | undefined;
export function setTestRounds(on: boolean) {
  if (import.meta.env.DEV) testLengths = on ? { focusMin: 1, shortBreakMin: 1, longBreakMin: 1, roundsPerLong: 4 } : undefined;
}
export const testRoundsOn = () => testLengths !== undefined;
/** The timer lengths to send with a `focusTimer` action: undefined means the saved settings. */
export const timerFocus = () => testLengths;
const timerSettings = (s: Settings): Settings => (testLengths ? { ...s, focus: testLengths } : s);

/**
 * Keeps the focus timer running on every screen: ticks once a second (and when the window shows again) so a
 * phase that ran out is saved at its endsAt, and hands the notifications still ahead to the native clock.
 * Mount once, in the shell.
 */
export function useFocusRunner() {
  const { data } = useApp();
  const run = useCelebrate();
  const { state } = data.focusRun;
  const deadline = state.phase === "idle" || state.pausedAt ? 0 : Date.parse(state.endsAt);

  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      // A tick before the deadline can't advance anything. Don't wake the app reducer for it.
      if (Date.now() >= deadline) run({ t: "focusTimer", cmd: { do: "tick" }, now: new Date().toISOString(), focus: timerFocus() });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [deadline, run]);

  const plan = useMemo(() => plannedNotices(data, new Date().toISOString(), timerSettings(data.settings)), [data]);
  const key = JSON.stringify(plan);
  useEffect(() => {
    // A failed schedule only costs the reminder; the timer itself keeps running in the app.
    scheduleNotices(plan).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
