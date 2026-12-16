import { useEffect, useState } from "react";
import { newId } from "../../core/data";
import { promptText, type FocusCommand } from "../../core/focus";
import { nextChapter } from "../../core/courses";
import { lastUsedTrack } from "../../core/data";
import { rankSubtopics } from "../../core/nextSteps";
import { loadPack } from "../../core/packs";
import { FOCUS_MUSIC, isCoursePack, type AppData, type FocusKind, type FocusMusic, type FocusTarget } from "../../core/types";
import { ensureNotifyPermission, notifyAllowed } from "../../platform/notify";
import { TodayTotalsCard } from "../components/TodayTotalsCard";
import { clock } from "../components/FocusMini";
import type { FocusStation } from "../components/FocusMusicPlayer";
import { WindowsMediaControls, type WindowsPlayer } from "../components/WindowsMediaControls";
import { onWindows } from "../../platform/windowsMedia";
import { Select } from "../components/Select";
import { topicName, topicOptions } from "../components/TopicOptions";
import { setTestRounds, testRoundsOn, timerFocus } from "../focusRunner";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { Tip } from "../components/Tip";

const MUSIC_LABEL: Record<FocusMusic, string> = {
  off: "Off", lofi: "Lo-fi", classical: "Classical", windows: "Windows media · Spotify & other players",
};
const KIND_LABEL: Record<FocusKind, string> = { study: "Study topic", work: "Work task", free: "Nothing in particular" };

/** Tasks a round can be for: not done, in a project that isn't archived. */
const openTasks = (data: AppData) =>
  data.tasks.filter((t) => t.status !== "done" && data.projects.some((p) => p.id === t.projectId && !p.archived));

function targetText(data: AppData, t: FocusTarget): string {
  if (t.kind === "free") return KIND_LABEL.free;
  if (t.kind === "work") return data.tasks.find((x) => x.id === t.taskId)?.title ?? "A work task";
  const track = data.tracks.find((x) => x.id === t.trackId);
  if (!track) return t.subtopicId;
  const pack = loadPack(track.packId, data.customPacks);
  const sub = pack.subtopics.find((s) => s.id === t.subtopicId);
  if (!sub) return topicName(pack, t.subtopicId);
  return isCoursePack(pack) ? `${sub.text} (${pack.name})` : `${sub.id} ${sub.text}`;
}

/**
 * `taskId`: a work task to open with already chosen ("Start focus" on a task). `study`: a track's topic or chapter,
 * from "Start focus" on its card.
 */
export function Focus({ taskId: picked, study, station, remote }: {
  taskId?: string; study?: { trackId: string; subtopicId: string }; station: FocusStation; remote: WindowsPlayer;
}) {
  const { data, goal, active, today, dispatch } = useApp();
  const run = useCelebrate();
  const { state, prompt } = data.focusRun;
  const { focus, focusMusic, focusVolume } = data.settings;
  const tasks = openTasks(data);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const [kind, setKind] = useState<FocusKind>(picked ? "work" : goal ? "study" : tasks.length ? "work" : "free");
  const [pickedTrack, setPickedTrack] = useState(study?.trackId ?? lastUsedTrack(data)?.id);
  const studied = active.find((a) => a.track.id === pickedTrack) ?? active[0];
  const [pickedSub, setSubId] = useState(study?.subtopicId ?? "");
  // Nothing chosen (or another track's topic): the cert's top-ranked topic, or the course's next chapter.
  const subId = !studied ? ""
    : studied.pack.subtopics.some((s) => s.id === pickedSub) ? pickedSub
    : (isCoursePack(studied.pack)
        ? nextChapter(studied.pack, studied.track)?.id
        : rankSubtopics(data, studied.pack, studied.track, today)[0]?.subtopicId) ?? studied.pack.subtopics[0].id;
  const [taskId, setTaskId] = useState(picked ?? tasks[0]?.id ?? "");
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => { notifyAllowed().then(setAllowed, () => setAllowed(null)); }, []);

  const send = (cmd: FocusCommand) => run({ t: "focusTimer", cmd, now: new Date().toISOString(), focus: timerFocus() });

  function target(): FocusTarget | null {
    if (kind === "study") return studied && subId ? { kind, trackId: studied.track.id, subtopicId: subId } : null;
    if (kind === "work") return tasks.some((t) => t.id === taskId) ? { kind, taskId } : null;
    return { kind: "free" };
  }
  const chosen = target();

  function start(test = false) {
    if (!chosen || state.phase !== "idle") return;
    setTestRounds(test);
    send({ do: "start", target: chosen, id: newId() });
    // First use: Windows may ask. The timer runs either way; only the reminder needs it.
    if (!allowed) ensureNotifyPermission().then(setAllowed, () => setAllowed(false));
  }

  const paused = state.phase !== "idle" && state.pausedAt !== undefined;
  function toggle() {
    if (state.phase === "idle") start(testRoundsOn());
    else send({ do: paused ? "resume" : "pause" });
  }

  // Space starts, pauses and resumes, unless a control has focus (Space presses it) or a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, button, a, summary, [contenteditable]")) return;
      if (document.querySelector("[role=dialog], [role=alertdialog]")) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const left = state.phase === "idle" ? focus.focusMin * 60_000 : Date.parse(state.endsAt) - (state.pausedAt ? Date.parse(state.pausedAt) : now);
  const phaseText =
    state.phase === "idle" ? "Ready" : state.phase === "focus" ? "Focus" : state.long ? "Long break" : "Short break";
  const roundText =
    state.phase === "break" ? `Round ${state.done} done` : `Round ${state.done + 1} · long break every ${focus.roundsPerLong}`;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Focus</h1>
        <Tip id="focus" />
        <p className="muted">{focus.focusMin} min focus, {focus.shortBreakMin} min breaks, {focus.longBreakMin} min after every {focus.roundsPerLong} rounds. Change them in Settings &gt; Focus timer.</p>
      </header>

      {allowed === false && (
        <div className="banner" role="status">
          Canopy shows a Windows notification when a round or a break ends, so you can minimise it while you work.
          Windows is blocking them. <button className="link" onClick={() => ensureNotifyPermission().then(setAllowed)}>Allow notifications</button>
          {" "}or turn them on in Windows Settings → System → Notifications.
        </div>
      )}

      <section className="grid two">
        <div className="card focus-timer">
          <div className="row">
            <span className="label grow">{roundText}</span>
            <span className={`pill ${state.phase}`}>{paused ? "Paused" : phaseText}</span>
          </div>
          <div className="countdown" role="timer" aria-label={`${phaseText}, ${clock(left)} left`}>{clock(left)}</div>
          {state.phase === "focus" && <p className="muted">For: {targetText(data, state.target)}</p>}
          <div className="row">
            {state.phase === "idle" ? (
              <button className="btn primary" onClick={() => start()} disabled={!chosen}>Start focus <kbd>Space</kbd></button>
            ) : (
              <button className="btn primary" onClick={toggle}>{paused ? "Resume" : "Pause"} <kbd>Space</kbd></button>
            )}
            {state.phase !== "idle" && (
              <button className="btn" onClick={() => send({ do: "skip" })}>{state.phase === "focus" ? "Skip to break" : "Skip break"}</button>
            )}
            {state.phase !== "idle" && <button className="btn" onClick={() => send({ do: "stop" })}>Stop timer</button>}
            {import.meta.env.DEV && state.phase === "idle" && (
              <button className="btn small" onClick={() => start(true)} disabled={!chosen}>Start 1-min test round</button>
            )}
          </div>
          <div className="form-row focus-music">
            <Select label="Music station" value={focusMusic}
              options={FOCUS_MUSIC.filter((v) => v !== "windows" || onWindows || v === focusMusic)
                .map((value) => ({ value, label: MUSIC_LABEL[value] }))}
              onChange={(value) => dispatch({ t: "setSettings", s: { focusMusic: value } })} />
            {focusMusic !== "windows" && (
              <label>
                <span className="label">Volume · {focusVolume}%</span>
                <input type="range" min={0} max={100} value={focusVolume} disabled={focusMusic === "off"}
                  aria-valuetext={`${focusVolume}%`}
                  onChange={(e) => dispatch({ t: "setSettings", s: { focusVolume: e.target.valueAsNumber } })} />
              </label>
            )}
          </div>
          {focusMusic === "windows" && <WindowsMediaControls remote={remote} />}
          {station && (
            <div className="form-row">
              <Select label={`Track · ${station.tracks.length} on shuffle`} value={station.current.id}
                options={station.tracks.map(({ id, title }) => ({ value: id, label: title }))}
                onChange={station.pick} />
              <button className="btn" onClick={station.next}>Skip track</button>
            </div>
          )}
        </div>

        <div className="card">
          {state.phase === "idle" ? (
            <fieldset className="setup-group focus-target">
              <legend>What is this round for?</legend>
              {(["study", "work", "free"] as FocusKind[]).map((k) => (
                <label key={k} className="check-label">
                  <input type="radio" name="focus-kind" value={k} checked={kind === k} onChange={() => setKind(k)}
                    disabled={(k === "study" && !goal) || (k === "work" && !tasks.length)} />
                  {KIND_LABEL[k]}
                  {k === "study" && !goal && <span className="muted small">(set a goal first)</span>}
                  {k === "work" && !tasks.length && <span className="muted small">(no open work tasks)</span>}
                </label>
              ))}
              {kind === "study" && studied && (
                <>
                  <Select label="Track" value={studied.track.id} onChange={(v) => { setPickedTrack(v); setSubId(""); }}
                    options={active.map((a) => ({ value: a.track.id, label: a.pack.name }))} />
                  <Select label={isCoursePack(studied.pack) ? "Chapter" : "Topic"} value={subId} onChange={setSubId} options={topicOptions(studied.pack)}>
                    <span className="muted small">A finished round logs a read session on it and earns XP like one.</span>
                  </Select>
                </>
              )}
              {kind === "work" && tasks.length > 0 && (
                <Select label="Task" value={taskId} onChange={setTaskId} options={tasks.map((t) => ({ value: t.id, label: t.title }))}>
                  <span className="muted small">Work rounds count towards today's focus time, not XP.</span>
                </Select>
              )}
            </fieldset>
          ) : (
            <>
              <h2>Break</h2>
              {prompt.length ? null : <p className="muted">Your break prompt shows here when the round ends.</p>}
            </>
          )}
          {prompt.length > 0 && (
            <div className="break-prompt" role="status">
              <div className="label">Break</div>
              <div className="big small-big">{promptText(prompt)}</div>
              <div className="row">
                <button className="btn primary" onClick={() => run({ t: "answerPrompt", result: "done", at: new Date().toISOString() })}>Did it</button>
                <button className="btn" onClick={() => run({ t: "answerPrompt", result: "skipped", at: new Date().toISOString() })}>Skip</button>
              </div>
            </div>
          )}
        </div>
      </section>

      <TodayTotalsCard title="Today" />
    </div>
  );
}
