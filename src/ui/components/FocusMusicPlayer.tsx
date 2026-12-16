/** One sidebar player for the lifetime of the shell, including setup and practice-test rounds. */
import { useEffect, useRef, useState } from "react";
import { focusMusicUntil, STATIONS, tuneStation } from "../../core/focusMusic";
import { FOCUS_MUSIC, type FocusMusic } from "../../core/types";
import { onWindows } from "../../platform/windowsMedia";
import { useApp } from "../state";
import { Select } from "./Select";
import { useWindowsPlayer, WindowsMediaControls } from "./WindowsMediaControls";

const MUSIC_LABEL: Record<FocusMusic, string> = {
  off: "Off", lofi: "Lo-fi", classical: "Classical", windows: "Windows media",
};

/** A station's shuffle bag survives pauses, station changes and closing the controls. */
function useStation(music: FocusMusic) {
  const [queues, setQueues] = useState(() => ({ lofi: tuneStation("lofi"), classical: tuneStation("classical") }));
  const started = useRef({ lofi: false, classical: false });
  if (music === "off" || music === "windows") return null;
  const queue = queues[music];
  const pick = (id?: string) => {
    // Choosing an opener shouldn't count the suggested song as played.
    const previous = id && !started.current[music] ? undefined : queue;
    setQueues({ ...queues, [music]: tuneStation(music, previous, id) });
  };
  return {
    current: queue.current, tracks: STATIONS[music], pick, next: () => pick(),
    onPlaying: () => { started.current[music] = true; },
  };
}

function usePlayback(src: string | undefined, volume: number, follow: boolean, deadline: number | null) {
  const audio = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Zero is paused, Infinity is manual playback. Only a timer transition overrides a manual choice.
  const [until, setUntil] = useState(0);
  const offline = !!src;
  useEffect(() => {
    if (!offline) setUntil(0);
    else if (follow) setUntil(deadline && deadline > Date.now() ? deadline : 0);
    else setUntil((current) => current ? Infinity : 0);
  }, [offline, follow, deadline]);

  useEffect(() => {
    if (audio.current) audio.current.volume = volume / 100;
  }, [src, volume, attempt]);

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

  const toggle = () => {
    if (failed) setAttempt((n) => n + 1);
    else setUntil(until ? 0 : Infinity);
  };
  return { audio, attempt, failed, toggle, playing: !!until && !failed };
}

export function FocusMusicPlayer() {
  const { data, dispatch } = useApp();
  const { focusMusic, focusVolume, musicFollowsTimer } = data.settings;
  const [expanded, setExpanded] = useState(false);
  const station = useStation(focusMusic);
  const remote = useWindowsPlayer();
  const src = station ? `/music/${station.current.id}.ogg` : undefined;
  const deadline = musicFollowsTimer ? focusMusicUntil(data.focusRun.state) : null;
  const { audio, attempt, failed, toggle, playing } = usePlayback(src, focusVolume, musicFollowsTimer, deadline);
  const action = failed ? "Retry" : playing ? "Pause" : "Play";

  return (
    <section className="music" aria-label="Music">
      <button className="music-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        Music <span className="mono muted">{MUSIC_LABEL[focusMusic]}</span>
        <span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
      </button>
      {station && (
        <>
          <audio key={`${src}:${attempt}`} ref={audio} preload="none" onPlaying={station.onPlaying} onEnded={station.next} />
          <div className="music-song small" role="status" title={`${station.current.title} · ${station.current.artist}`}>
            <span className="sr-only">{playing ? "Now playing" : "Paused"}: </span>
            <div>{playing && <span aria-hidden="true">▶ </span>}{station.current.title}</div>
            <div className="muted">{station.current.artist}</div>
          </div>
          {failed && <span className="field-err" role="status">Couldn't play this track.</span>}
          <div className="music-buttons">
            <button className="btn small" aria-label={`${action} music`} onClick={toggle}>{action}</button>
            <button className="btn small" aria-label="Skip track" onClick={station.next}>Skip</button>
          </div>
        </>
      )}
      {expanded && (
        <div className="music-options small">
          <Select className="music-station" label="Station" aria-label="Music station" value={focusMusic}
            options={FOCUS_MUSIC.filter((v) => v !== "windows" || onWindows || v === focusMusic)
              .map((value) => ({ value, label: MUSIC_LABEL[value] }))}
            onChange={(value) => dispatch({ t: "setSettings", s: { focusMusic: value } })} />
          {station && (
            <>
              <Select label={`Track · ${station.tracks.length} on shuffle`} value={station.current.id}
                options={station.tracks.map(({ id, title, artist }) => ({ value: id, label: `${title} · ${artist}` }))}
                onChange={station.pick} />
              <label className="music-volume">
                <span className="label">Volume {focusVolume}%</span>
                <input type="range" min={0} max={100} value={focusVolume} aria-valuetext={`${focusVolume}%`}
                  onChange={(e) => dispatch({ t: "setSettings", s: { focusVolume: e.target.valueAsNumber } })} />
              </label>
              <label className="check-label">
                <input type="checkbox" checked={musicFollowsTimer}
                  onChange={(e) => dispatch({ t: "setSettings", s: { musicFollowsTimer: e.target.checked } })} />
                Follow Focus timer
              </label>
            </>
          )}
          {focusMusic === "windows" && <WindowsMediaControls remote={remote} />}
        </div>
      )}
    </section>
  );
}
