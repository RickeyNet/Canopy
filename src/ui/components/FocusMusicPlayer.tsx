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
    if (!player) return;
    // Release the old decoder and its single compressed track on skip, retry or switch-off.
    return () => {
      player.pause();
      if (player.src) URL.revokeObjectURL(player.src);
      player.removeAttribute("src");
      player.load();
    };
  }, [src, attempt]);

  useEffect(() => {
    const player = audio.current;
    setFailed(false);
    if (!player || !src || until <= Date.now()) return;
    const controller = new AbortController();
    const { signal } = controller;
    const play = async () => {
      // Tauri's embedded asset handler returns the entire file even for range requests.
      // Fetch once and let the browser seek in the blob, including after a pause.
      if (!player.src) {
        const response = await fetch(src, { signal });
        if (!response.ok) throw new Error("Music unavailable");
        const track = await response.blob();
        if (signal.aborted || until <= Date.now()) return;
        player.src = URL.createObjectURL(track);
      }
      await player.play();
    };
    play().catch(() => { if (!signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      player.pause();
    };
  }, [src, until, attempt]);

  if (!station) return null;
  return (
    <>
      <audio key={`${src}:${attempt}`} ref={audio} preload="none" onEnded={station.next} />
      {failed && <div className="banner" role="status">
        Focus music couldn’t play. The timer is still running.{" "}
        <button className="link" onClick={() => setAttempt((n) => n + 1)}>Retry music</button>
      </div>}
    </>
  );
}
