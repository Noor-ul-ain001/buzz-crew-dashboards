import type { Metadata } from "next";
import { Suspense } from "react";
import TasksView from "./view";

export const metadata: Metadata = {
  title: "Task Status · The Buzz Crew",
};

export default function HrTasksPage({ searchParams }: PageProps<"/hr/tasks">) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading tasks…</div>
      }
    >
      <TasksView searchParams={searchParams} />
    </Suspense>
  );
}
