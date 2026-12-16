/** Offline focus stations. Song ids name the bundled files in public/music. */
import type { FocusMusic } from "./types";

/** Keep only a canonical playlist link, never the sharing token or an arbitrary opener URL. */
export function playlistUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const match = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?playlist\/([a-zA-Z0-9]{22})\/?(?:[?#].*)?$/.exec(input.trim());
  return match ? `https://open.spotify.com/playlist/${match[1]}` : null;
}

type Station = Exclude<FocusMusic, "off" | "windows">;
interface Song { id: string; title: string }
interface Queue { current: Song; remaining: Song[] }

export const STATIONS: Record<Station, Song[]> = {
  lofi: [
    { id: "lofi", title: "Window Seat" },
    { id: "afterglow", title: "Afterglow" },
    { id: "rain", title: "Rain on Cedar" },
    { id: "lanterns", title: "Paper Lanterns" },
    { id: "night-bus", title: "Night Bus" },
    { id: "terrace", title: "Roof Terrace" },
    { id: "moon", title: "Half Moon" },
    { id: "drift", title: "Driftwood" },
    { id: "press", title: "French Press" },
    { id: "sunrise", title: "Slow Sunrise" },
    { id: "tape", title: "Mixtape in Blue" },
    { id: "garden", title: "Pocket Garden" },
  ],
  classical: [
    { id: "well-tempered", title: "Bach · Prelude in C major" },
    { id: "pathetique", title: "Beethoven · Pathétique, Adagio" },
    { id: "intermezzo", title: "Brahms · Intermezzo in A major" },
    { id: "waltz", title: "Brahms · Waltz No. 15" },
    { id: "e-minor", title: "Chopin · Prelude in E minor" },
    { id: "nocturne", title: "Chopin · Nocturne Op. 9 No. 2" },
    { id: "arabesque", title: "Debussy · Arabesque No. 1" },
    { id: "clair", title: "Debussy · Clair de lune" },
    { id: "berceuse", title: "Fauré · Berceuse" },
    { id: "mozart", title: "Mozart · Andante, K. 545" },
    { id: "tema", title: "Mozart · Theme, K. 331" },
    { id: "dreaming", title: "Schumann · Träumerei" },
  ],
};

/** Draw without replacement. A manual pick may replay a song but never resets the rest of the queue. */
export function tuneStation(station: Station, previous?: Queue, pick?: string, random = Math.random): Queue {
  const songs = STATIONS[station];
  const remaining = previous?.remaining.length ? previous.remaining : songs;
  // At the start of a new cycle the previous song is eligible again, but not as the first draw.
  const choices = remaining.filter((song) => song !== previous?.current);
  const current = songs.find((song) => song.id === pick) ?? choices[Math.floor(random() * choices.length)];
  return { current, remaining: remaining.filter((song) => song !== current) };
}
