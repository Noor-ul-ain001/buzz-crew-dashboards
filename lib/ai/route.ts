import "server-only";
import { z } from "zod";
import { getViewer } from "@/lib/auth/viewer";
import type { Role } from "@/lib/auth/token";
import { runAssistant, type AssistantEvent } from "./assistant";

const Body = z.object({
  question: z.string().trim().min(1).max(4000),
  conversationId: z.number().int().positive().nullable().optional(),
});

/**
 * POST handler for one area's assistant (COO, HR or crew). Streams
 * newline-delimited JSON events: conversation id, tool progress, filed
 * approvals, then the answer. The viewer's role limits what it can read.
 */
export function assistantHandler(role: Role) {
  return async function POST(req: Request) {
    const v = await getViewer();
    if (!v) return Response.json({ error: "Not signed in" }, { status: 401 });
    if (v.role !== role) return Response.json({ error: "Forbidden" }, { status: 403 });

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Send { question, conversationId? }" }, { status: 400 });

    const enc = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const emit = (e: AssistantEvent) => controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
        try {
          await runAssistant(v, parsed.data.question, parsed.data.conversationId ?? null, emit);
        } catch (e) {
          emit({ type: "error", message: e instanceof Error ? e.message : "Something went wrong." });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
  };
}
