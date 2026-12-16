import "server-only";
import { GROQ_MODEL } from "./client";

/**
 * Minimal client for Groq's OpenAI-compatible Chat Completions API, used by the
 * assistant and report narratives when GROQ_API_KEY is set. Tool definitions are
 * the same ERP tools Claude gets, converted to the OpenAI "function" format.
 */

const URL = "https://api.groq.com/openai/v1/chat/completions";

export type GroqToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type GroqMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: GroqToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type GroqTool = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };

export class GroqError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Used when the main model's daily token limit runs out; free keys get a separate daily quota per model. */
const GROQ_FALLBACK_MODEL = process.env.GROQ_FALLBACK_MODEL || "openai/gpt-oss-20b";
/** Until this time (ms), skip the main model: its daily limit is used up. */
let mainModelBlockedUntil = 0;

/**
 * Free-tier keys allow few tokens per minute: on 429, wait as long as Groq asks (up to 45 s in all) and retry.
 * When the daily token limit of the main model is used up, switch to the fallback model for an hour.
 */
export async function groqChat(body: { messages: GroqMessage[]; tools?: GroqTool[]; max_tokens?: number; temperature?: number }, onWait?: (seconds: number) => void) {
  let waited = 0;
  for (;;) {
    const model = Date.now() < mainModelBlockedUntil && GROQ_FALLBACK_MODEL !== GROQ_MODEL ? GROQ_FALLBACK_MODEL : GROQ_MODEL;
    try {
      return await groqOnce(body, model);
    } catch (e) {
      if (!(e instanceof GroqError) || e.status !== 429) throw e;
      if (/per day|TPD/i.test(e.message) && model === GROQ_MODEL && GROQ_FALLBACK_MODEL !== GROQ_MODEL) {
        mainModelBlockedUntil = Date.now() + 60 * 60 * 1000;
        continue;
      }
      const m = /try again in (?:(\d+)m)?([\d.]+)(ms|s)/i.exec(e.message);
      const secs = m ? Number(m[1] ?? 0) * 60 + Number(m[2]) / (m[3] === "ms" ? 1000 : 1) : 10;
      if (waited + secs > 45) throw e;
      waited += secs + 0.5;
      onWait?.(Math.ceil(secs));
      await new Promise((r) => setTimeout(r, (secs + 0.5) * 1000));
    }
  }
}

async function groqOnce(body: { messages: GroqMessage[]; tools?: GroqTool[]; max_tokens?: number; temperature?: number }, model: string) {
  const res = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: body.temperature ?? 0.2,
      max_tokens: body.max_tokens ?? 4096,
      // gpt-oss models think before answering; keep that short so answers fit the per-minute token budget.
      ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      messages: body.messages,
      ...(body.tools?.length ? { tools: body.tools, tool_choice: "auto" } : {}),
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const json = (await res.json().catch(() => null)) as {
    error?: { message?: string; code?: string };
    model?: string;
    usage?: unknown;
    choices?: { finish_reason: string; message: { content: string | null; tool_calls?: GroqToolCall[] } }[];
  } | null;
  if (!res.ok || !json?.choices?.[0]) throw new GroqError(res.status, json?.error?.message ?? `HTTP ${res.status}`, json?.error?.code);
  const choice = json.choices[0];
  return { message: choice.message, finish: choice.finish_reason, model: json.model ?? model, usage: json.usage };
}

export function describeGroqError(e: unknown): string {
  if (e instanceof GroqError) {
    if (e.status === 401) return "Groq rejected the API key.";
    if (e.status === 403) return "This Groq key is not allowed to use the configured model.";
    if (e.status === 404) return `Groq doesn't know the model "${GROQ_MODEL}". Set GROQ_MODEL to a current model.`;
    if (e.status === 429) {
      // Say which limit was hit: per-minute limits clear quickly, the daily token limit does not.
      const daily = /per day|TPD|RPD/i.test(e.message);
      return daily ? "Groq's daily free limit is used up. Answers come from offline mode until it resets." : "Groq is rate limited right now. Try again in a minute.";
    }
    return `Groq API error ${e.status}: ${e.message}`;
  }
  if (e instanceof Error && e.name === "TimeoutError") return "Groq took too long to answer.";
  return e instanceof Error ? `Could not reach Groq: ${e.message}` : "Unknown error";
}
