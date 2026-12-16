import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { playlistUrl, STATIONS, tuneStation } from "../../src/core/focusMusic";

describe("Spotify playlist shortcuts", () => {
  const id = "37i9dQZF1DX8NTLI2TtZa6";
  it("strips tracking parameters and locale prefixes", () => {
    expect(playlistUrl(` https://open.spotify.com/intl-de/playlist/${id}?si=abc `))
      .toBe(`https://open.spotify.com/playlist/${id}`);
  });
  it.each([`https://open.spotify.com.evil.org/playlist/${id}`, `https://open.spotify.com/track/${id}`,
    `https://open.spotify.com/playlist/${id}/more`, "spotify:playlist:bad", "javascript:alert(1)", null])
    ("rejects non-playlist links: %s", (input) => expect(playlistUrl(input)).toBeNull());
});

describe("focus music stations", () => {
  it("ships each track as a distinct local audio file", () => {
    const songs = Object.values(STATIONS).flat();
    expect(new Set(songs.map((s) => s.id)).size).toBe(songs.length);
    for (const song of songs) {
      const file = readFileSync(`public/music/${song.id}.ogg`);
      expect(file.toString("ascii", 0, 4)).toBe("OggS");
    }
  });

  it.each(["lofi", "classical"] as const)("plays all of %s before repeating, even across a shuffle boundary", (station) => {
    const songs = STATIONS[station];
    // Draw from the end until song zero is last, then try to draw it again at the boundary.
    let queue = tuneStation(station, undefined, undefined, () => 0.999);
    for (let cycle = 0; cycle < 2; cycle++) {
      const played = new Set<string>();
      for (let i = 0; i < songs.length; i++) {
        const last = queue.current;
        played.add(last.id);
        queue = tuneStation(station, queue, undefined, () => queue.remaining.length ? 0.999 : 0);
        expect(queue.current).not.toBe(last);
      }
      expect(played.size).toBe(songs.length);
    }
  });

  it("lets a listener pick a track without putting already played songs back in the queue", () => {
    const [a, b, c] = STATIONS.lofi;
    let queue = tuneStation("lofi", undefined, a.id);
    queue = tuneStation("lofi", queue, c.id);
    expect(queue.current).toBe(c);
    expect(queue.remaining).toContain(b);
    expect(queue.remaining).not.toContain(a);
    expect(queue.remaining).not.toContain(c);
  });
});
