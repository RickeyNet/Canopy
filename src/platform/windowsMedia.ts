/** Selected Windows transport session, not a Spotify account or the global media keys. */
import { invoke } from "@tauri-apps/api/core";

export const onWindows = globalThis.navigator?.userAgent.includes("Windows") ?? false;

export interface MediaPlayer {
  id: number;
  app: string;
  title: string;
  artist: string;
  playing: boolean;
  canPlay: boolean;
  canPause: boolean;
  canPrevious: boolean;
  canNext: boolean;
}

export type MediaAction = "play" | "pause" | "previous" | "next";
type Request =
  | { type: "list" }
  | { type: "control"; player: number; action: MediaAction }
  | { type: "sync"; player: number | null; until: number | null };

/** Preserve the order of rapid pause/resume and disconnect commands across async IPC. */
let pending = Promise.resolve();
export function windowsMedia(request: Request): Promise<MediaPlayer[]> {
  const result = pending.then(() => invoke<MediaPlayer[]>("windows_media", { request }));
  pending = result.then(() => {}, () => {});
  return result;
}
