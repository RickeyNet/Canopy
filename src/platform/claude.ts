import Anthropic from "@anthropic-ai/sdk";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { CoachError } from "./aiError";
import type { AiImage } from "./aiImage";

export const AI_MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (best)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (cheaper)" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (cheapest)" },
];

/**
 * The Anthropic API-key provider (reach it through `complete` in ai.ts). One Messages API call with the user's own key. Runs from the app window;
 * requests go through Tauri's HTTP plugin (no browser CORS).
 */
export async function callClaude(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  opts: { timeoutMs?: number; image?: AiImage } = {},
): Promise<string> {
  const client = new Anthropic({
    apiKey,
    dangerouslyAllowBrowser: true, // desktop app, user's own key on their own machine
    fetch: tauriFetch as unknown as typeof fetch,
    timeout: opts.timeoutMs ?? 30_000,
    maxRetries: 1,
  });
  // Haiku has no server-side refusal fallback; Opus/Sonnet route declined requests via "default".
  const fallback = model.startsWith("claude-haiku") ? {} : { fallbacks: "default" as const };
  const { image } = opts;
  const content = image
    ? [{ type: "image" as const, source: { type: "base64" as const, media_type: image.mediaType, data: image.data } }, { type: "text" as const, text: user }]
    : user;
  try {
    const res = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      ...fallback,
      output_config: { effort: "medium" },
      system,
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal") throw new CoachError("Claude declined this request", "refused");
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    if (!text) throw new CoachError("empty reply");
    return text;
  } catch (e) {
    if (e instanceof CoachError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new CoachError("the API key was rejected", "bad-key");
    if (e instanceof Anthropic.PermissionDeniedError) throw new CoachError("this key can't use that model", "model-not-available");
    if (e instanceof Anthropic.RateLimitError) throw new CoachError("rate limited, try again in a minute", "rate-limited");
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new CoachError("the request timed out", "timeout");
    if (e instanceof Anthropic.APIConnectionError) throw new CoachError("no connection to the API", "offline");
    if (e instanceof Anthropic.APIError) throw new CoachError(`API error ${e.status ?? ""}`.trim());
    throw new CoachError(e instanceof Error ? e.message : "unknown error");
  }
}
