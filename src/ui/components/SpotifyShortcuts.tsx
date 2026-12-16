/** User-named links only. Opening a playlist doesn't grant access to a Spotify account. */
import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { playlistUrl } from "../../core/focusMusic";
import { useApp } from "../state";
import { ConfirmDialog } from "./ConfirmDialog";

export function SpotifyShortcuts() {
  const { data, dispatch } = useApp();
  const links = data.settings.spotifyPlaylists;
  const [name, setName] = useState("");
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [remove, setRemove] = useState<(typeof links)[number]>();
  const save = (spotifyPlaylists: typeof links) => dispatch({ t: "setSettings", s: { spotifyPlaylists } });

  function add() {
    const url = playlistUrl(input);
    if (!url) return setError("Use a link like https://open.spotify.com/playlist/… from Share → Copy link to playlist.");
    if (links.some((p) => p.url === url)) return setError("That playlist is already saved.");
    save([...links, { name: name.trim(), url }]);
    setName("");
    setInput("");
    setError("");
  }

  async function open(link: string) {
    const url = playlistUrl(link);
    if (!url) return;
    setError("");
    await openUrl(`spotify:playlist:${url.split("/").pop()}`).catch(() => openUrl(url))
      .catch(() => setError("Couldn’t open the playlist. Check your Spotify app or browser."));
  }

  return (
    <details className="playlist-shortcuts">
      <summary>Spotify playlist shortcuts ({links.length})</summary>
      <p className="muted small">Open a playlist here, then press Play in Spotify. No account connection needed.</p>
      {links.map((p) => (
        <div className="row" key={p.url}>
          <button className="link grow" onClick={() => void open(p.url)}>Open {p.name}</button>
          <button className="btn small" onClick={() => setRemove(p)} aria-label={`Remove ${p.name}`}>Remove</button>
        </div>
      ))}
      <form className="form-row" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <label><span className="label">Playlist name</span>
          <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
        <label><span className="label">Spotify playlist link</span>
          <input value={input} onChange={(e) => setInput(e.target.value)} />
        </label>
        <button className="btn small" disabled={!name.trim() || !input.trim()}>Save shortcut</button>
      </form>
      {error && <p role="alert" className="field-err">{error}</p>}
      {remove && (
        <ConfirmDialog title={`Remove shortcut to ${remove.name}?`} onCancel={() => setRemove(undefined)}>
          <p>This won’t change your Spotify playlist.</p>
          <div className="row">
            <button className="btn" onClick={() => setRemove(undefined)}>Cancel</button>
            <button className="btn danger" onClick={() => {
              save(links.filter((p) => p.url !== remove.url));
              setRemove(undefined);
            }}>Remove shortcut</button>
          </div>
        </ConfirmDialog>
      )}
    </details>
  );
}
