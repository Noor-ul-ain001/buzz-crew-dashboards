import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { db } from "../erp/db";
import type { Viewer } from "../erp/access";

/** Stored conversations. Full API messages are kept so later turns keep context. */

export type Display =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string; mode: "claude" | "offline"; tools: string[]; sources: string[]; approvals: { id: number; title: string }[] };

export type ChatMessage = { id: number; role: "user" | "assistant"; display: Display; created_at: string };

export async function createConversation(v: Viewer, title: string): Promise<number> {
  const now = new Date().toISOString();
  const r = await db().prepare("INSERT INTO conversations (user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?)").run(v.userId, title.slice(0, 120), now, now);
  return Number(r.lastInsertRowid);
}

export async function ownsConversation(v: Viewer, id: number): Promise<boolean> {
  return !!await db().prepare("SELECT 1 FROM conversations WHERE id = ? AND user_id = ?").get(id, v.userId);
}

export async function appendMessage(conversationId: number, role: "user" | "assistant", content: Anthropic.Beta.BetaMessageParam["content"], display?: Display) {
  const now = new Date().toISOString();
  await db()
    .prepare("INSERT INTO conversation_messages (conversation_id, role, content, display, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(conversationId, role, JSON.stringify(content), display ? JSON.stringify(display) : null, now);
  await db().prepare("UPDATE conversations SET updated_at = ? WHERE id = ?").run(now, conversationId);
}

/** API history for the next request. */
export async function apiHistory(conversationId: number): Promise<Anthropic.Beta.BetaMessageParam[]> {
  const rows = await db().prepare("SELECT role, content FROM conversation_messages WHERE conversation_id = ? ORDER BY id").all(conversationId) as { role: "user" | "assistant"; content: string }[];
  return rows.map((r) => ({ role: r.role, content: JSON.parse(r.content) }));
}

/** Plain-text history (questions and final answers) for providers that don't share Claude's message format. */
export async function textHistory(conversationId: number, limit = 12): Promise<{ role: "user" | "assistant"; content: string }[]> {
  const rows = await db()
    .prepare("SELECT role, display FROM conversation_messages WHERE conversation_id = ? AND display IS NOT NULL ORDER BY id DESC LIMIT ?")
    .all(conversationId, limit) as { role: "user" | "assistant"; display: string }[];
  return rows.reverse().map((r) => ({ role: r.role, content: (JSON.parse(r.display) as Display).text }));
}

/** What the chat UI shows. */
export async function chatMessages(v: Viewer, conversationId: number): Promise<ChatMessage[]> {
  if (!await ownsConversation(v, conversationId)) return [];
  const rows = await db()
    .prepare("SELECT id, role, display, created_at FROM conversation_messages WHERE conversation_id = ? AND display IS NOT NULL ORDER BY id")
    .all(conversationId) as { id: number; role: "user" | "assistant"; display: string; created_at: string }[];
  return rows.map((r) => ({ id: r.id, role: r.role, display: JSON.parse(r.display), created_at: r.created_at }));
}

export async function listConversations(v: Viewer, limit = 30) {
  return (await db().prepare("SELECT id, title, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?")
    .all(v.userId, limit)) as {
    id: number;
    title: string;
    updated_at: string;
  }[];
}
