import { invoke } from "@tauri-apps/api/core";
import type { AiProvider } from "../core/types";

/** Providers that use an API key; the Claude subscription signs in through Claude Code instead. */
export type KeyProvider = Exclude<AiProvider, "claude-code">;

/**
 * API keys live in the OS keychain, one entry per provider (Rust commands in src-tauri/src/lib.rs), never in
 * data.json. The Anthropic entry is the one earlier versions wrote, so a saved key carries over.
 */
export const getApiKey = (provider: KeyProvider) => invoke<string | null>("get_api_key", { provider });
export const setApiKey = (provider: KeyProvider, key: string) => invoke<void>("set_api_key", { provider, key });
export const deleteApiKey = (provider: KeyProvider) => invoke<void>("delete_api_key", { provider });
