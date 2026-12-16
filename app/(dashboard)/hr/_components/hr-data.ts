import type { Person } from "../../_components/avatar";
import type { PersonRef, WorkTask } from "@/lib/erp/work";
import { daysBetween, fmtDay } from "@/lib/erp/dates";
import { toPerson } from "../../coo/_components/erp-ui";

/* ERP tasks shaped for the HR (and crew) boards. Built on the server, passed to client components. */

export type Status = "todo" | "doing" | "review" | "done";
export type Priority = "Low" | "Normal" | "High" | "Urgent";

export type Staff = Person & { id: number; department: string };

export type AssignedTask = {
  id: number;
  title: string;
  details: string | null;
  project: string;
  assignee: Staff;
  by: Person | null;
  status: Status;
  priority: Priority;
  progress: number; // 0-100
  /** "Today", "Overdue · 3 Dec" or "16 Dec" */
  due: string;
  dueToday: boolean;
  overdue: boolean;
  /** YYYY-MM-DD */
  dueDate: string;
  /** days from today to the due date (negative when overdue) */
  dueIn: number;
  assigned: string;
};

export const toStaff = (p: PersonRef): Staff => ({ ...toPerson(p.name, p.avatar, p.job_title), id: p.id, department: p.department });

export function toAssignedTask(t: WorkTask, today: string): AssignedTask {
  const open = t.status !== "done";
  const dueToday = open && t.due_date === today;
  const overdue = open && t.due_date < today;
  return {
    id: t.id,
    title: t.title,
    details: t.details,
    project: t.project ?? "General",
    assignee: toStaff(t.assignee),
    by: t.assigned_by && t.assigned_by.id !== t.assignee.id ? toPerson(t.assigned_by.name, t.assigned_by.avatar, t.assigned_by.job_title) : null,
    status: t.status,
    priority: t.priority,
    progress: t.progress,
    due: dueToday ? "Today" : overdue ? `Overdue · ${fmtDay(t.due_date)}` : fmtDay(t.due_date),
    dueToday,
    overdue,
    dueDate: t.due_date,
    dueIn: daysBetween(today, t.due_date),
    assigned: fmtDay(t.created_at),
  };
}

/** Open task due today: drives the sidebar badge and "needs attention". */
export const isDueToday = (t: AssignedTask) => t.dueToday;

export const tasksFor = (tasks: AssignedTask[], person: { id: number }) => tasks.filter((t) => t.assignee.id === person.id);
