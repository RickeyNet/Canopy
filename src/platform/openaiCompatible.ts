import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import OpenAI from "openai";
import { CoachError } from "./aiError";
import type { AiImage } from "./aiImage";

export type OpenAiProvider = "openai" | "xai";

/**
 * Model ids and base URLs from each vendor's docs, read 2026-12-12:
 * https://developers.openai.com/api/docs/models and https://docs.grok.com/developers/models
 * (docs.x.ai redirects there; base URL: https://docs.grok.com/developers/quickstart).
 * The first model is the default, used while `aiModels` holds "".
 */
export const OPENAI_COMPATIBLE = {
  openai: {
    name: "OpenAI",
    baseURL: "https://api.openai.com/v1",
    keyHint: "sk-…",
    testModel: "gpt-6-luna",
    models: [
      { id: "gpt-6.2-sol", label: "GPT-6.2 Sol (everyday work)" },
      { id: "gpt-6.3-astra", label: "GPT-6.3 Astra (most capable)" },
      { id: "gpt-6.1-terra", label: "GPT-6.1 Terra (fast)" },
      { id: "gpt-6-luna", label: "GPT-6 Luna (most efficient)" },
    ],
  },
  xai: {
    name: "Grok",
    baseURL: "https://api.x.ai/v1",
    keyHint: "xai-…",
    testModel: "grok-4.7",
    models: [
      { id: "grok-4.7", label: "Grok 4.7 (best)" },
      { id: "grok-4.6", label: "Grok 4.6" },
      { id: "grok-4.5", label: "Grok 4.5" },
      { id: "grok-4.3", label: "Grok 4.3" },
    ],
  },
};

/** Reasoning models can take a while, so these calls ignore shorter timeouts. */
const MIN_TIMEOUT_MS = 90_000;

/** 429 codes that waiting a minute won't fix. */
const OUT_OF_QUOTA = /insufficient_quota|credit_balance_exhausted|(spend|usage)_limit_exceeded/;

/** Vendor messages can quote part of the key, so none of them reaches the error text. */
function toCoachError(e: unknown): CoachError {
  if (e instanceof CoachError) return e;
  if (e instanceof OpenAI.APIConnectionTimeoutError) return new CoachError("the request timed out", "timeout");
  if (e instanceof OpenAI.APIConnectionError) return new CoachError("no connection to the API", "offline");
  if (!(e instanceof OpenAI.APIError)) return new CoachError("unexpected error from the API client");
  // xAI answers a wrong key with 400, not only 401.
  if (e.status === 401 || (e.status === 400 && /api key/i.test(e.message))) {
    return new CoachError("the API key was rejected", "bad-key");
  }
  if (e.status === 403) {
    return new CoachError("this key can't use that model (check its permissions and your credits)", "model-not-available");
  }
  if (e.status === 404 || e.code === "model_not_found") {
    return new CoachError("that model isn't available to this key", "model-not-available");
  }
  if (e.status === 429) {
    return OUT_OF_QUOTA.test(`${e.code} ${e.type}`)
      ? new CoachError("your API credits or spend limit are used up", "usage-limit")
      : new CoachError("rate limited, try again in a minute", "rate-limited");
  }
  return new CoachError(`API error ${e.status ?? ""}`.trim());
}

/**
 * The OpenAI and xAI providers (reach them through `complete` in ai.ts): one Responses API call with the user's
 * own key, through Tauri's HTTP plugin. xAI's API is OpenAI-compatible, so only the base URL differs.
 */
export async function callOpenAiCompatible(
  provider: OpenAiProvider,
  apiKey: string,
  model: string,
  system: string,
  user: string,
  opts: { timeoutMs?: number; image?: AiImage } = {},
): Promise<string> {
  const { baseURL, models } = OPENAI_COMPATIBLE[provider];
  const { image } = opts;
  const content = image
    ? [
        { type: "input_image" as const, image_url: `data:${image.mediaType};base64,${image.data}`, detail: "high" as const },
        { type: "input_text" as const, text: user },
      ]
    : user;
  try {
    const client = new OpenAI({
      apiKey,
      baseURL,
      dangerouslyAllowBrowser: true, // desktop app, user's own key on their own machine
      fetch: tauriFetch as unknown as typeof fetch,
      timeout: Math.max(opts.timeoutMs ?? 0, MIN_TIMEOUT_MS),
      maxRetries: 1,
    });
    const res = await client.responses.create({
      model: model || models[0].id,
      // The system prompt goes in `input`: xAI's docs show no `instructions` parameter.
      input: [{ role: "system", content: system }, { role: "user", content }],
      store: false, // don't keep the study log on the vendor's servers
    });
    const refused = res.output.some((o) => o.type === "message" && o.content.some((c) => c.type === "refusal"));
    if (refused) throw new CoachError("the model declined this request", "refused");
    const text = res.output_text.trim();
    if (!text) throw new CoachError("empty reply");
    return text;
  } catch (e) {
    throw toCoachError(e);
  }
}
