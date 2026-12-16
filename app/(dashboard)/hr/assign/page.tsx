import type { Metadata } from "next";
import { Suspense } from "react";
import AssignView from "./view";

export const metadata: Metadata = {
  title: "Assign Tasks · The Buzz Crew",
};

export default function HrAssignPage({ searchParams }: PageProps<"/hr/assign">) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading the form…</div>
      }
    >
      <AssignView searchParams={searchParams} />
    </Suspense>
  );
}
