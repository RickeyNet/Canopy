import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { focusMusicUntil, playlistUrl, STATIONS, tuneStation } from "../../src/core/focusMusic";

describe("music following the timer", () => {
  const endsAt = "2026-12-16T14:25:00Z";
  const focus = { phase: "focus", done: 0, id: "round", target: { kind: "free" }, startedAt: "2026-12-16T14:00:00Z", endsAt } as const;

  it("only supplies a playback deadline for a running focus round", () => {
    expect(focusMusicUntil({ phase: "idle", done: 0 })).toBeNull();
    expect(focusMusicUntil(focus)).toBe(Date.parse(endsAt));
    expect(focusMusicUntil({ ...focus, pausedAt: focus.startedAt })).toBeNull();
    expect(focusMusicUntil({ phase: "break", done: 1, long: false, endsAt })).toBeNull();
    expect(focusMusicUntil({ phase: "break", done: 4, long: true, endsAt })).toBeNull();
  });
});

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

  it.each(["lofi", "classical"] as const)("credits all 12 %s recordings in the files and the guide", (station) => {
    const songs = STATIONS[station];
    expect(songs).toHaveLength(12);
    expect(new Set(songs.map((s) => s.artist)).size).toBeGreaterThanOrEqual(station === "classical" ? 12 : 5);
    const credits = readFileSync("docs/wiki/Focus-timer-and-work.md", "utf8");
    for (const song of songs) {
      expect(song.artist).toBeTruthy();
      expect(credits).toContain(song.artist);
      const tags = readFileSync(`public/music/${song.id}.ogg`).subarray(0, 1024).toString();
      expect(tags).toContain(song.artist);
      expect(tags).toContain("https://creativecommons.org/");
      const source = station === "classical"
        ? tags.match(/https:\/\/commons\.wikimedia\.org\/wiki\/File:[^\s]+?\.(?:ogg|oga|flac)/)?.[0]
        : tags.match(/https:\/\/freemusicarchive\.org\/music\/(?:[a-z0-9-]+\/){3}/)?.[0];
      expect(source).toBeDefined();
      expect(credits).toContain(source);
    }
  });

  it("avoids consecutive artists when another is available", () => {
    const [first, same] = STATIONS.lofi.filter((s) => s.artist === STATIONS.lofi[0].artist);
    const other = STATIONS.lofi.find((s) => s.artist !== first.artist)!;
    const queue = { current: first, remaining: [same, other] };
    expect(tuneStation("lofi", queue, undefined, () => 0).current).toBe(other);
    expect(tuneStation("lofi", queue, same.id).current).toBe(same);
    expect(tuneStation("lofi", { current: first, remaining: [same] }).current).toBe(same);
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
