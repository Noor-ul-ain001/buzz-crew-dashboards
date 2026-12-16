import { assistantHandler } from "@/lib/ai/route";

export const maxDuration = 300;

/** Ask Buzz AI. Streams newline-delimited JSON events (see lib/ai/route.ts). */
export const POST = assistantHandler("employee");
