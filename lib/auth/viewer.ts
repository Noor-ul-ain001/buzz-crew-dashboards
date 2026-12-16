import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "../erp/db";
import type { Viewer } from "../erp/access";
import { syncEnvLogins } from "./password";
import { SESSION_COOKIE, homeFor, verifySession, type Role } from "./token";

/** The signed-in user, or null. Reads the session cookie. */
export async function getViewer(): Promise<Viewer | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // ERP data comes from a synchronous SQLite driver and the session check reads
  // the clock: tell Next.js that request-time IO follows, so neither is prerendered.
  await io();
  const session = verifySession(token);
  if (!session) return null;
  syncEnvLogins(); // env logins are linked in this process's database too (see lib/auth/password.ts)
  const row = db()
    .prepare("SELECT u.id, u.role, u.email, e.id AS eid, e.name FROM users u JOIN employees e ON e.id = u.employee_id WHERE u.id = ?")
    .get(session.uid) as { id: number; role: Role; email: string; eid: number; name: string } | undefined;
  if (!row || row.role !== session.role) return null;
  // Placeholder addresses are never verified by a provider: such sessions predate social sign-in, or were revoked.
  if (row.email.toLowerCase().endsWith("@buzzcrew.example")) return null;
  return { userId: row.id, employeeId: row.eid, role: row.role, name: row.name, email: row.email };
}

/** For pages and server actions: the signed-in viewer, who must have one of `roles`. */
export async function requireRole(...roles: Role[]): Promise<Viewer> {
  const v = await getViewer();
  // Through the sign-out route, so a stale cookie is cleared (the proxy would bounce /sign-in back here otherwise).
  if (!v) redirect("/auth/signout");
  if (!roles.includes(v.role)) redirect(homeFor(v.role));
  return v;
}
