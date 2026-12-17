"use server";

import type { Role } from "@/lib/auth/token";
import { requireRole } from "@/lib/auth/viewer";
import { listThreads, markRead, openDm, sendMessage, threadMessages, type ChatMessage, type ChatThread } from "@/lib/erp/chat";

/* Team chat. `area` is the dashboard the chat is open in (coo, hr or crew). */

export type ChatArea = "coo" | "hr" | "crew";
export type ChatState = { threads: ChatThread[]; activeId: number | null; messages: ChatMessage[]; error?: string };

const roleOf: Record<ChatArea, Role> = { coo: "coo", hr: "hr", crew: "employee" };

async function viewer(area: ChatArea) {
  return requireRole(roleOf[area] ?? "employee");
}

/** Threads plus the messages of the open one (marking it read). Polled by the client. */
export async function chatState(area: ChatArea, activeId: number | null): Promise<ChatState> {
  const v = await viewer(area);
  const threads = await listThreads(v);
  const id = activeId && threads.some((t) => t.id === activeId) ? activeId : (threads[0]?.id ?? null);
  if (!id) return { threads, activeId: null, messages: [] };
  await markRead(v, id);
  return { threads: threads.map((t) => (t.id === id ? { ...t, unread: 0 } : t)), activeId: id, messages: await threadMessages(v, id) };
}

export async function sendChat(area: ChatArea, threadId: number, text: string, replyTo: number | null = null): Promise<ChatState> {
  const v = await viewer(area);
  try {
    await sendMessage(v, threadId, text, replyTo);
  } catch (e) {
    return { ...(await chatState(area, threadId)), error: e instanceof Error ? e.message : "Couldn't send." };
  }
  return chatState(area, threadId);
}

/** What a messages page opens with: the personal chat with `to` when given (e.g. /hr/messages?to=12), else the latest chat. */
export async function initialChat(area: ChatArea, to: number | null): Promise<ChatState> {
  if (!to) return chatState(area, null);
  try {
    return await startDm(area, to);
  } catch (e) {
    return { ...(await chatState(area, null)), error: e instanceof Error ? e.message : "Couldn't open that chat." };
  }
}

export async function startDm(area: ChatArea, employeeId: number): Promise<ChatState> {
  const v = await viewer(area);
  return chatState(area, await openDm(v, employeeId));
}
