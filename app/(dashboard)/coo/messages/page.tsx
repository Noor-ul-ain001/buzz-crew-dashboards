import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/viewer";
import { chatPeople } from "@/lib/erp/chat";
import { initialChat } from "../../chat-actions";
import { MessagesPanel } from "../../_components/messages-panel";

export const metadata: Metadata = {
  title: "Messages · The Buzz Crew",
};

export default async function CooMessagesPage({ searchParams }: PageProps<"/coo/messages">) {
  const v = await requireRole("coo");
  const sp = await searchParams;
  const to = Number(Array.isArray(sp.to) ? sp.to[0] : sp.to) || null;
  return <MessagesPanel area="coo" initial={await initialChat("coo", to)} people={await chatPeople(v)} />;
}
