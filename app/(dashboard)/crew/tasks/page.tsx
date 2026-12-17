import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/viewer";
import { db } from "@/lib/erp/db";
import { today } from "@/lib/erp/dates";
import { listWork } from "@/lib/erp/work";
import { toPerson } from "../../coo/_components/erp-ui";
import { toAssignedTask } from "../../hr/_components/hr-data";
import { TasksBoard } from "../_components/tasks-board";

export const metadata: Metadata = {
  title: "Tasks · The Buzz Crew",
};

export default async function CrewTasksPage() {
  const v = await requireRole("employee");
  const t = today();
  const me = await db().prepare("SELECT name, job_title, avatar FROM employees WHERE id = ?").get(v.employeeId) as { name: string; job_title: string; avatar: string };
  return <TasksBoard tasks={(await listWork(v)).map((x) => toAssignedTask(x, t))} me={toPerson(me.name, me.avatar, me.job_title)} />;
}
