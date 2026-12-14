/**
 * The one door to the AI providers: the coach, the quiz and Settings call `complete` and catch `CoachError`.
 * Prompts come from src/core/aiContext.ts and are the same for every provider.
 */
import type { AiProvider, Settings } from "../core/types";
import { CoachError } from "./aiError";
import { callClaude } from "./claude";
import { callClaudeCode } from "./claudeCode";
import { callOpenAiCompatible } from "./openaiCompatible";
import type { AiImage } from "./aiImage";
import { getApiKey } from "./secrets";

export { CoachError, type AiErrorKind } from "./aiError";
export type { AiImage } from "./aiImage";

export interface AiChoice {
  provider: AiProvider;
  /** "" means the provider's own default. */
  model: string;
}

/** The provider and model chosen in Settings. */
export const aiChoice = (s: Settings): AiChoice => ({ provider: s.aiProvider, model: s.aiModels[s.aiProvider] });

export interface CompleteOptions extends AiChoice {
  /** For Claude Code only a longer wait than its own 120 s counts, since it starts slowly. */
  timeoutMs?: number;
  /** Try this key instead of the saved one (Settings tests a key before saving it). */
  apiKey?: string;
  /** A picture sent with the prompt. */
  image?: AiImage;
}

export async function complete(system: string, user: string, opts: CompleteOptions): Promise<string> {
  switch (opts.provider) {
    case "claude-code":
      return callClaudeCode(opts.model, system, user, opts.image, opts.timeoutMs);
    case "anthropic":
    case "openai":
    case "xai": {
      const key = opts.apiKey ?? (await getApiKey(opts.provider));
      if (!key) throw new CoachError("no API key is saved", "no-key");
      const o = { timeoutMs: opts.timeoutMs, image: opts.image };
      return opts.provider === "anthropic"
        ? callClaude(key, opts.model, system, user, o)
        : callOpenAiCompatible(opts.provider, key, opts.model, system, user, o);
    }
  }
}

/** Whether the coach can be offered: an API provider needs its saved key. Claude Code reports problems when called. */
export async function aiReady(provider: AiProvider): Promise<boolean> {
  if (provider === "claude-code") return true;
  return !!(await getApiKey(provider).catch(() => null));
}
