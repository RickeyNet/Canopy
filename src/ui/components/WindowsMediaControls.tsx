/** Follow the timer from the shell; only poll for track titles while the controls are visible. */
import { useEffect, useState } from "react";
import { focusMusicUntil } from "../../core/focusMusic";
import { onWindows, windowsMedia, type MediaAction, type MediaPlayer } from "../../platform/windowsMedia";
import { useApp } from "../state";
import { Select } from "./Select";
import { SpotifyShortcuts } from "./SpotifyShortcuts";

export function useWindowsPlayer() {
  const { data } = useApp();
  const [player, select] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [syncError, setSyncError] = useState(false);
  const enabled = data.settings.focusMusic === "windows" && onWindows;
  const target = enabled && follow ? player : null;
  const until = focusMusicUntil(data.focusRun.state);

  useEffect(() => { if (!enabled) select(null); }, [enabled]);
  useEffect(() => {
    if (!target) return;
    return () => { void windowsMedia({ type: "sync", player: null, until: null }).catch(() => {}); };
  }, [target]);
  useEffect(() => {
    setSyncError(false);
    if (!target) return;
    let active = true;
    windowsMedia({ type: "sync", player: target, until }).catch(() => { if (active) setSyncError(true); });
    return () => { active = false; };
  }, [target, until]);

  return { player, select, follow, setFollow, syncError };
}

export type WindowsPlayer = ReturnType<typeof useWindowsPlayer>;

function appName(app: string) {
  const name = app.split(/[\\/]/).pop() ?? app;
  if (/^spotify(?:\.exe|ab\.spotifymusic_.+)?$/i.test(name)) return "Spotify";
  return name.replace(/\.exe$/i, "");
}

export function WindowsMediaControls({ remote }: { remote: WindowsPlayer }) {
  const [players, setPlayers] = useState<MediaPlayer[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, refresh] = useState(0);
  const current = players.find((p) => p.id === remote.player);

  useEffect(() => {
    if (!onWindows) return;
    let active = true;
    let timer: number;
    const poll = async () => {
      if (!document.hidden) {
        try {
          const list = await windowsMedia({ type: "list" });
          if (active) {
            setPlayers(list);
            setUnavailable(false);
          }
        } catch {
          if (active) setUnavailable(true);
        }
      }
      if (active) timer = window.setTimeout(poll, 3000);
    };
    void poll();
    return () => { active = false; window.clearTimeout(timer); };
  }, [revision]);

  async function send(action: MediaAction) {
    if (!current || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await windowsMedia({ type: "control", player: current.id, action });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      refresh((n) => n + 1);
    }
  }

  if (!onWindows) return <p className="muted">Windows media controls need Windows. Choose an offline station instead.</p>;
  return (
    <>
      <Select label="Player" value={current ? String(current.id) : ""}
        options={[{ value: "", label: "Choose a player…" }, ...players.map((p) => ({
          value: String(p.id), label: appName(p.app) + (players.some((other) => other !== p && other.app === p.app)
            ? ` · ${p.title || p.id}` : ""),
        }))]}
        onChange={(id) => { remote.select(id ? Number(id) : null); setFailed(false); }} />
      {unavailable ? <p role="status">Windows media controls are unavailable. The timer still works.</p> : !current ? (
        <p className="muted small">Start music in Spotify or another Windows player, then choose it here. This list refreshes automatically.</p>
      ) : (
        <>
          <div className="media-track" role="status">
            <span className="label">{current.playing ? "Now playing" : "Not playing"}</span>
            {[current.title, current.artist].filter(Boolean).join(" · ") || appName(current.app)}
          </div>
          <div className="music-buttons">
            <button className="btn small" aria-label="Previous track" disabled={busy || !current.canPrevious} onClick={() => send("previous")}>Prev</button>
            <button className="btn small" aria-label={current.playing ? "Pause music" : "Play music"}
              disabled={busy || !(current.playing ? current.canPause : current.canPlay)}
              onClick={() => send(current.playing ? "pause" : "play")}>{current.playing ? "Pause" : "Play"}</button>
            <button className="btn small" aria-label="Skip track" disabled={busy || !current.canNext} onClick={() => send("next")}>Skip</button>
          </div>
          <label className="check-label">
            <input type="checkbox" checked={remote.follow} onChange={(e) => remote.setFollow(e.target.checked)} />
            Pause and resume music with the timer
          </label>
          <p className="muted small">Canopy only resumes music it paused. Adjust volume in your player.</p>
        </>
      )}
      {(failed || remote.syncError) && <p className="field-err" role="status">Couldn't control the player. Check it is still open.</p>}
      <SpotifyShortcuts />
    </>
  );
}
