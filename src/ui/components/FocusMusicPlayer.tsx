/** Lives in the shell so navigating away from Focus (or starting a practice-test round) keeps the same player. */
import { useEffect, useRef, useState } from "react";
import { STATIONS, tuneStation } from "../../core/focusMusic";
import { useApp } from "../state";

/** Keep each station's shuffle bag in the shell, not the saved timer or the Focus screen. */
export function useFocusStation() {
  const { data } = useApp();
  const music = data.settings.focusMusic;
  const [queues, setQueues] = useState(() => ({ lofi: tuneStation("lofi"), classical: tuneStation("classical") }));
  if (music === "off" || music === "windows") return null;
  const queue = queues[music];
  const pick = (id?: string) => {
    // Choosing the opener before a round starts shouldn't count the suggested song as played.
    const previous = id && data.focusRun.state.phase !== "focus" ? undefined : queue;
    setQueues({ ...queues, [music]: tuneStation(music, previous, id) });
  };
  return { current: queue.current, tracks: STATIONS[music], pick, next: () => pick() };
}

export type FocusStation = ReturnType<typeof useFocusStation>;

export function FocusMusicPlayer({ station }: { station: FocusStation }) {
  const { data } = useApp();
  const { state } = data.focusRun;
  const { focusVolume } = data.settings;
  const audio = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const src = station ? `/music/${station.current.id}.ogg` : undefined;
  const until = state.phase === "focus" && !state.pausedAt ? Date.parse(state.endsAt) : 0;

  useEffect(() => {
    if (audio.current) audio.current.volume = focusVolume / 100;
  }, [src, focusVolume, attempt]);

  useEffect(() => {
    const player = audio.current;
    setFailed(false);
    // A saved round may have expired before the first timer tick after launch.
    if (!player || until <= Date.now()) return;
    let active = true;
    player.play().catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      player.pause(); // Pause between rounds too. A track change replaces the element.
    };
  }, [src, until, attempt]);

  if (!station) return null;
  return (
    <>
      <audio key={`${src}:${attempt}`} ref={audio} src={src} preload="none" onEnded={station.next} />
      {failed && <div className="banner" role="status">
        Focus music couldn’t play. The timer is still running.{" "}
        <button className="link" onClick={() => setAttempt((n) => n + 1)}>Retry music</button>
      </div>}
    </>
  );
}
