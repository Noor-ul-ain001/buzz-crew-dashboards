import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { db } from "../erp/db";
import type { Viewer } from "../erp/access";

/** Stored conversations. Full API messages are kept so later turns keep context. */

export type Display =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string; mode: "claude" | "offline"; tools: string[]; sources: string[]; approvals: { id: number; title: string }[] };

export type ChatMessage = { id: number; role: "user" | "assistant"; display: Display; created_at: string };

export function createConversation(v: Viewer, title: string): number {
  const now = new Date().toISOString();
  const r = db().prepare("INSERT INTO conversations (user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?)").run(v.userId, title.slice(0, 120), now, now);
  return Number(r.lastInsertRowid);
}

export function ownsConversation(v: Viewer, id: number): boolean {
  return !!db().prepare("SELECT 1 FROM conversations WHERE id = ? AND user_id = ?").get(id, v.userId);
}

export function appendMessage(conversationId: number, role: "user" | "assistant", content: Anthropic.Beta.BetaMessageParam["content"], display?: Display) {
  const now = new Date().toISOString();
  db()
    .prepare("INSERT INTO conversation_messages (conversation_id, role, content, display, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(conversationId, role, JSON.stringify(content), display ? JSON.stringify(display) : null, now);
  db().prepare("UPDATE conversations SET updated_at = ? WHERE id = ?").run(now, conversationId);
}

/** API history for the next request. */
export function apiHistory(conversationId: number): Anthropic.Beta.BetaMessageParam[] {
  const rows = db().prepare("SELECT role, content FROM conversation_messages WHERE conversation_id = ? ORDER BY id").all(conversationId) as { role: "user" | "assistant"; content: string }[];
  return rows.map((r) => ({ role: r.role, content: JSON.parse(r.content) }));
}

/** Plain-text history (questions and final answers) for providers that don't share Claude's message format. */
export function textHistory(conversationId: number, limit = 12): { role: "user" | "assistant"; content: string }[] {
  const rows = db()
    .prepare("SELECT role, display FROM conversation_messages WHERE conversation_id = ? AND display IS NOT NULL ORDER BY id DESC LIMIT ?")
    .all(conversationId, limit) as { role: "user" | "assistant"; display: string }[];
  return rows.reverse().map((r) => ({ role: r.role, content: (JSON.parse(r.display) as Display).text }));
}

/** What the chat UI shows. */
export function chatMessages(v: Viewer, conversationId: number): ChatMessage[] {
  if (!ownsConversation(v, conversationId)) return [];
  const rows = db()
    .prepare("SELECT id, role, display, created_at FROM conversation_messages WHERE conversation_id = ? AND display IS NOT NULL ORDER BY id")
    .all(conversationId) as { id: number; role: "user" | "assistant"; display: string; created_at: string }[];
  return rows.map((r) => ({ id: r.id, role: r.role, display: JSON.parse(r.display), created_at: r.created_at }));
}

export function listConversations(v: Viewer, limit = 30) {
  return db().prepare("SELECT id, title, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?").all(v.userId, limit) as {
    id: number;
    title: string;
    updated_at: string;
  }[];
}
