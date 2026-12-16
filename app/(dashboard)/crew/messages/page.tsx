import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/viewer";
import { chatPeople } from "@/lib/erp/chat";
import { chatState } from "../../chat-actions";
import { MessagesPanel } from "../../_components/messages-panel";

export const metadata: Metadata = {
  title: "Messages · The Buzz Crew",
};

export default async function CrewMessagesPage() {
  const v = await requireRole("employee");
  return <MessagesPanel area="crew" initial={await chatState("crew", null)} people={chatPeople(v)} />;
}
