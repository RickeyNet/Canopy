/** Only the clock redraws as seconds pass, not the study picker, totals or music controls. */
import { useLayoutEffect, useState } from "react";
import { useApp } from "../state";

export function FocusClock({ label, compact = false }: { label: string; compact?: boolean }) {
  const { data } = useApp();
  const { state } = data.focusRun;
  const end = state.phase === "idle" ? 0 : Date.parse(state.endsAt);
  const paused = state.phase !== "idle" && state.pausedAt ? Date.parse(state.pausedAt) : undefined;
  const [now, setNow] = useState(Date.now);

  // Refresh before paint on start/resume: the old timestamp may be many minutes behind.
  useLayoutEffect(() => {
    if (!end || paused !== undefined) return;
    let timer: number;
    function update() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const time = Date.now();
      setNow(time);
      // Align to the next change in displayed seconds, rather than drifting from the deadline.
      const left = end - time;
      if (left > 0) timer = window.setTimeout(update, left % 1000 || 1000);
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [end, paused]);

  const seconds = state.phase === "idle" ? data.settings.focus.focusMin * 60 : Math.max(0, Math.ceil((end - (paused ?? now)) / 1000));
  const text = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return <span className={compact ? "mono num" : "countdown"} role="timer" aria-label={`${label}, ${text} left`}>{text}</span>;
}
