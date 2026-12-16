/** Offline focus stations. Song ids name the bundled files in public/music. */
import type { FocusMusic, RoundState } from "./types";

/** Both offline stations and the Windows remote follow only unpaused focus rounds. */
export function focusMusicUntil(state: RoundState): number | null {
  return state.phase === "focus" && !state.pausedAt ? Date.parse(state.endsAt) : null;
}

/** Keep only a canonical playlist link, never the sharing token or an arbitrary opener URL. */
export function playlistUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const match = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?playlist\/([a-zA-Z0-9]{22})\/?(?:[?#].*)?$/.exec(input.trim());
  return match ? `https://open.spotify.com/playlist/${match[1]}` : null;
}

type Station = Exclude<FocusMusic, "off" | "windows">;
interface Song { id: string; title: string; artist: string }
interface Queue { current: Song; remaining: Song[] }

export const STATIONS: Record<Station, Song[]> = {
  lofi: [
    { id: "exploration", title: "Exploration", artist: "Purrple Cat" },
    { id: "washed-up", title: "Washed Up", artist: "HoliznaCC0" },
    { id: "lucid-sky", title: "Lucid Sky", artist: "1000 Handz" },
    { id: "track-two", title: "Track Two", artist: "A. Cooper" },
    { id: "aupres-des-nuages", title: "Auprès des Nuages", artist: "L'Esprit d'Sfign" },
    { id: "midnight-diner", title: "The Midnight Diner", artist: "Purrple Cat" },
    { id: "roof-tops", title: "Roof Tops", artist: "HoliznaCC0" },
    { id: "midnight-in-c-minor", title: "Midnight In C Minor", artist: "1000 Handz" },
    { id: "track-five", title: "Track Five", artist: "A. Cooper" },
    { id: "nights-in-belgium", title: "Nights in Begium", artist: "L'Esprit d'Sfign" },
    { id: "twilight-market", title: "Twilight Market", artist: "Purrple Cat" },
    { id: "one-night-in-france", title: "One Night In France", artist: "HoliznaCC0" },
  ],
  classical: [
    { id: "goldberg-aria", title: "Bach · Goldberg Variations, Aria", artist: "Kimiko Ishizaka" },
    { id: "brandenburg-andante", title: "Bach · Brandenburg Concerto No. 2, Andante", artist: "Lexington Bach Choir Orchestra" },
    { id: "goldstein-nocturne", title: "Chopin · Nocturne Op. 9 No. 2", artist: "Martha Goldstein" },
    { id: "goedhart-clair", title: "Debussy · Clair de lune", artist: "Laurens Goedhart" },
    { id: "american-lento", title: "Dvořák · American Quartet, Lento", artist: "Seraphina Quartet" },
    { id: "morning-mood", title: "Grieg · Morning Mood", artist: "Czech National Symphony Orchestra" },
    { id: "violin-andante", title: "Mendelssohn · Violin Concerto, Andante", artist: "Hankyung Arte Philharmonic" },
    { id: "wasei-pavane", title: "Ravel · Pavane pour une infante défunte", artist: "Wasei Dúo" },
    { id: "the-swan", title: "Saint-Saëns · The Swan", artist: "John Michel" },
    { id: "gymnopedie", title: "Satie · Gymnopédie No. 1", artist: "Robin Alciatore" },
    { id: "alhambra", title: "Tárrega · Recuerdos de la Alhambra", artist: "Carlo Alberto Boni" },
    { id: "spring-largo", title: "Vivaldi · Spring, Largo", artist: "John Harrison" },
  ],
};

/** Draw without replacement. A manual pick may replay a song but never resets the rest of the queue. */
export function tuneStation(station: Station, previous?: Queue, pick?: string, random = Math.random): Queue {
  const songs = STATIONS[station];
  const remaining = previous?.remaining.length ? previous.remaining : songs;
  // At the start of a new cycle the previous song is eligible again, but not as the first draw.
  const eligible = remaining.filter((song) => song !== previous?.current);
  const different = eligible.filter((song) => song.artist !== previous?.current.artist);
  const choices = different.length ? different : eligible;
  const current = songs.find((song) => song.id === pick) ?? choices[Math.floor(random() * choices.length)];
  return { current, remaining: remaining.filter((song) => song !== current) };
}
