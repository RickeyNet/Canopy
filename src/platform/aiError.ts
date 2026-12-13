export type AiErrorKind =
  | "no-key" | "bad-key" | "rate-limited" | "model-not-available" | "timeout" | "not-installed"
  | "not-signed-in" | "usage-limit" | "refused" | "offline" | "failed";

/** Thrown with a short, user-facing reason. `kind` is the same for every provider. */
export class CoachError extends Error {
  constructor(message: string, readonly kind: AiErrorKind = "failed") {
    super(message);
  }
}
