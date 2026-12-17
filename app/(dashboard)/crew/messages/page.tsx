import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/viewer";
import { chatPeople } from "@/lib/erp/chat";
import { initialChat } from "../../chat-actions";
import { MessagesPanel } from "../../_components/messages-panel";

export const metadata: Metadata = {
  title: "Messages · The Buzz Crew",
};

export default async function CrewMessagesPage({ searchParams }: PageProps<"/crew/messages">) {
  const v = await requireRole("employee");
  const sp = await searchParams;
  const to = Number(Array.isArray(sp.to) ? sp.to[0] : sp.to) || null;
  return <MessagesPanel area="crew" initial={await initialChat("crew", to)} people={await chatPeople(v)} />;
}
