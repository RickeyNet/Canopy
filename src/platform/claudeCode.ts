import { invoke } from "@tauri-apps/api/core";
import { CoachError, type AiErrorKind } from "./aiError";
import type { AiImage } from "./aiImage";

const REASONS: Partial<Record<AiErrorKind, string>> = {
  "not-installed": "Claude Code isn't installed, or `claude` isn't on your PATH",
  "not-signed-in": "Claude Code isn't signed in (run `claude` in a terminal and sign in)",
  "usage-limit": "your Claude plan's usage limit is reached, try again later",
  timeout: "Claude Code timed out",
  "model-not-available": "your Claude plan can't use that model",
};

/**
 * One reply from the user's Claude subscription, through the local `claude` CLI
 * (src-tauri/src/claude_code.rs, which also sets the timeout: 120 s, or `timeoutMs` when longer, up to 600 s).
 * "" is Claude Code's own default model.
 */
export async function callClaudeCode(model: string, system: string, user: string, image?: AiImage, timeoutMs?: number): Promise<string> {
  try {
    return await invoke<string>("claude_code_complete", {
      system, prompt: user, model: model || null, ...(image ? { image } : {}),
      ...(timeoutMs ? { timeoutSecs: Math.ceil(timeoutMs / 1000) } : {}),
    });
  } catch (e) {
    const { kind, detail } = (typeof e === "object" && e ? e : { detail: String(e) }) as { kind?: AiErrorKind; detail?: string };
    const reason = kind && REASONS[kind];
    throw new CoachError(reason ?? `Claude Code failed${detail ? ` (${detail})` : ""}`, kind ?? "failed");
  }
}
