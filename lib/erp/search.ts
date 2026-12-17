import "server-only";
import type { Viewer } from "./access";
import { db } from "./db";
import { fmtDay } from "./dates";
import { statusLabel, type TaskStatus } from "./work";

/** A record the top-bar search can find. Shown only when the query matches it. */
export type SearchRecord = { label: string; sub: string; href: string; icon: "users" | "pie" | "wallet" | "tasks" | "briefcase" };

const LIMIT = 300;

/**
 * Records the top-bar search finds for this viewer, each linking to the page
 * that shows it. Same scope as the pages themselves: the COO sees the company,
 * HR sees people, projects and tasks, employees see their own tasks and leads.
 */
export async function searchRecords(v: Viewer): Promise<SearchRecord[]> {
  const d = db();
  const out: SearchRecord[] = [];

  if (v.role === "coo" || v.role === "hr") {
    const people = (await d
      .prepare(
        `SELECT e.id, e.name, e.job_title, dp.name AS department FROM employees e JOIN departments dp ON dp.id = e.department_id
         WHERE e.status != 'left' AND e.id != ? ORDER BY e.name LIMIT ${LIMIT}`,
      )
      .all(v.employeeId)) as { id: number; name: string; job_title: string; department: string }[];
    const area = v.role;
    for (const p of people)
      out.push({ label: p.name, sub: `${p.job_title} · ${p.department} · message`, href: `/${area}/messages?to=${p.id}`, icon: "users" });

    const projects = (await d.prepare(`SELECT name, status FROM projects ORDER BY name LIMIT ${LIMIT}`).all()) as { name: string; status: string }[];
    for (const p of projects)
      out.push({ label: p.name, sub: `Project · ${p.status[0].toUpperCase()}${p.status.slice(1).replace("_", " ")}`, href: area === "coo" ? "/coo/business?tab=projects" : "/hr/projects", icon: "pie" });
  }

  if (v.role === "coo") {
    const clients = (await d.prepare(`SELECT name, industry FROM clients ORDER BY name LIMIT ${LIMIT}`).all()) as { name: string; industry: string }[];
    for (const c of clients) out.push({ label: c.name, sub: `Client · ${c.industry}`, href: "/coo/business?tab=clients", icon: "briefcase" });

    const invoices = (await d
      .prepare(`SELECT i.number, i.status, c.name AS client FROM invoices i JOIN clients c ON c.id = i.client_id ORDER BY i.id DESC LIMIT ${LIMIT}`)
      .all()) as { number: string; status: string; client: string }[];
    for (const i of invoices) out.push({ label: i.number, sub: `Invoice · ${i.client} · ${i.status[0].toUpperCase()}${i.status.slice(1)}`, href: "/coo/business?tab=invoices", icon: "wallet" });
  }

  if (v.role === "hr") {
    const tasks = (await d
      .prepare(`SELECT t.title, t.status, e.name AS assignee FROM tasks t JOIN employees e ON e.id = t.assignee_id WHERE t.status != 'done' ORDER BY t.id DESC LIMIT ${LIMIT}`)
      .all()) as { title: string; status: string; assignee: string }[];
    for (const t of tasks) out.push({ label: t.title, sub: `Task · ${t.assignee} · ${statusLabel[t.status as TaskStatus] ?? t.status}`, href: "/hr/tasks", icon: "tasks" });
  }

  if (v.role === "employee") {
    const tasks = (await d
      .prepare(`SELECT title, status, due_date FROM tasks WHERE assignee_id = ? ORDER BY (status = 'done'), due_date LIMIT ${LIMIT}`)
      .all(v.employeeId)) as { title: string; status: string; due_date: string }[];
    for (const t of tasks) out.push({ label: t.title, sub: `Task · ${statusLabel[t.status as TaskStatus] ?? t.status} · due ${fmtDay(t.due_date)}`, href: "/crew/tasks", icon: "tasks" });

    const leads = (await d
      .prepare(`SELECT c.name AS client, l.stage FROM leads l JOIN clients c ON c.id = l.client_id WHERE l.agent_id = ? ORDER BY l.updated_at DESC LIMIT ${LIMIT}`)
      .all(v.employeeId)) as { client: string; stage: string }[];
    for (const l of leads) out.push({ label: l.client, sub: `Lead · ${l.stage[0].toUpperCase()}${l.stage.slice(1)}`, href: "/crew/leads", icon: "briefcase" });
  }

  return out;
}
