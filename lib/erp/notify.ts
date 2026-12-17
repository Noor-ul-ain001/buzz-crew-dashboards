import "server-only";
import type { Role } from "../auth/token";
import type { Viewer } from "./access";
import { db } from "./db";

/*
 * In-app notifications: written when something happens (an employee reports,
 * HR acknowledges), read by the bell, which polls them and pops up new ones.
 */

export type AppNotification = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  href: string;
  at: string;
  read: boolean;
  actor: { name: string; avatar: string; job_title: string } | null;
};

/** Each recipient's highest role (COO over HR over employee), which picks their dashboard. */
async function roleOf(employeeId: number): Promise<Role> {
  const roles = (await db().prepare("SELECT role FROM users WHERE employee_id = ?").all(employeeId) as { role: Role }[]).map((r) => r.role);
  return roles.includes("coo") ? "coo" : roles.includes("hr") ? "hr" : "employee";
}

/** Employee ids of everyone who signs in as HR or the COO. */
export async function managerIds(): Promise<number[]> {
  return (await db().prepare("SELECT DISTINCT employee_id AS id FROM users WHERE role IN ('hr', 'coo')").all() as { id: number }[]).map((r) => r.id);
}

/**
 * Notifies each recipient (never the actor). `href` gets the recipient's role,
 * so one event can link HR, the COO and employees to their own pages.
 */
export async function notify(recipients: number[], n: { actorId: number | null; kind: string; title: string; body?: string | null; href: (role: Role) => string }) {
  const at = new Date().toISOString();
  const ins = db().prepare("INSERT INTO notifications (recipient_id, actor_id, kind, title, body, href, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
  for (const id of new Set(recipients)) {
    if (id === n.actorId) continue;
    await ins.run(id, n.actorId, n.kind, n.title.slice(0, 200), n.body?.slice(0, 300) ?? null, n.href(await roleOf(id)), at);
  }
}

/** The viewer's latest notifications, newest first. */
export async function myNotifications(v: Viewer, limit = 20): Promise<AppNotification[]> {
  const rows = await db()
    .prepare(
      `SELECT n.id, n.kind, n.title, n.body, n.href, n.created_at, n.read_at, a.name, a.avatar, a.job_title
       FROM notifications n LEFT JOIN employees a ON a.id = n.actor_id
       WHERE n.recipient_id = ? ORDER BY n.id DESC LIMIT ?`,
    )
    .all(v.employeeId, limit) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: r.id as number,
    kind: r.kind as string,
    title: r.title as string,
    body: (r.body as string) ?? null,
    href: r.href as string,
    at: r.created_at as string,
    read: r.read_at != null,
    actor: r.name ? { name: r.name as string, avatar: r.avatar as string, job_title: r.job_title as string } : null,
  }));
}

/** Marks some (or, with no ids, all) of the viewer's notifications read. */
export async function markNotificationsRead(v: Viewer, ids?: number[]) {
  const at = new Date().toISOString();
  if (!ids) {
    await db().prepare("UPDATE notifications SET read_at = ? WHERE recipient_id = ? AND read_at IS NULL").run(at, v.employeeId);
    return;
  }
  const clean = ids.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!clean.length) return;
  await db()
    .prepare(`UPDATE notifications SET read_at = ? WHERE recipient_id = ? AND read_at IS NULL AND id IN (${clean.map(() => "?").join(",")})`)
    .run(at, v.employeeId, ...clean);
}
