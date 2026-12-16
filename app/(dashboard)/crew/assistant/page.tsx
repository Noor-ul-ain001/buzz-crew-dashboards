import type { Metadata } from "next";
import { Suspense } from "react";
import AssistantView from "./assistant-view";

export const metadata: Metadata = {
  title: "Ask AI · The Buzz Crew",
};

export default function CrewAssistantPage({ searchParams }: PageProps<"/crew/assistant">) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[50vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Waking up Buzz AI…</div>
      }
    >
      <AssistantView searchParams={searchParams} />
    </Suspense>
  );
}
