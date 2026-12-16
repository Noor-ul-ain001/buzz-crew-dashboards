import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = process.env.BUZZ_AI_MODEL ?? "claude-opus-5-5";

/** Groq model for the assistant when GROQ_API_KEY is set (must support tool use). */
export const GROQ_MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";

export type Provider = "claude" | "groq";

/**
 * Which AI answers:
 *  - Claude when ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN is set (or BUZZ_AI_ENABLED=1 after `ant auth login`);
 *  - Groq when GROQ_API_KEY is set;
 *  - BUZZ_AI_PROVIDER=claude|groq picks one when both are configured.
 * With neither, the assistant runs in offline mode (keyword routing over the
 * same ERP tools) so the dashboard still works.
 */
export function aiProvider(): Provider | null {
  const claude = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.BUZZ_AI_ENABLED === "1");
  const groq = Boolean(process.env.GROQ_API_KEY);
  const pref = process.env.BUZZ_AI_PROVIDER;
  if (pref === "groq" && groq) return "groq";
  if (pref === "claude" && claude) return "claude";
  return claude ? "claude" : groq ? "groq" : null;
}

export function aiConfigured(): boolean {
  return aiProvider() !== null;
}

/** Shown in the UI: which provider and model answer. */
export function activeModel(): string {
  const p = aiProvider();
  return p === "groq" ? `Groq · ${GROQ_MODEL}` : p === "claude" ? `Claude · ${MODEL}` : "offline";
}

let client: Anthropic | undefined;
export function anthropic(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/** Server-side refusal fallback: route a declined request to another model inside the same call. */
export const FALLBACK = {
  betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[],
  fallbacks: "default" as const,
};

export function describeApiError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "Claude rejected the API credentials.";
  if (e instanceof Anthropic.PermissionDeniedError) return "This API key is not allowed to use the configured model.";
  if (e instanceof Anthropic.RateLimitError) return "Claude is rate limited right now. Try again in a minute.";
  if (e instanceof Anthropic.APIConnectionError) return "Could not reach the Claude API.";
  if (e instanceof Anthropic.APIError) return `Claude API error ${e.status ?? ""}: ${e.message}`;
  return e instanceof Error ? e.message : "Unknown error";
}
