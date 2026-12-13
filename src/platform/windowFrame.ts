import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { WindowFrame } from "../core/types";

/** Swap between Skilltree's own frame (no Windows decorations, square corners) and the Windows one. */
export async function applyWindowFrame(frame: WindowFrame): Promise<void> {
  const retro = frame === "retro";
  await getCurrentWindow().setDecorations(!retro);
  await invoke("set_square_corners", { square: retro });
}
