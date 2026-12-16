import "server-only";
import { db, tx } from "../erp/db";
import { AccessDenied, type Viewer } from "../erp/access";
import { audit } from "../erp/audit";
import { today } from "../erp/dates";
import type { Identity } from "./oauth";
import type { Role } from "./token";

/**
 * Who may sign in.
 *
 *  1. An email already linked to a user (approved before)     -> signed in with that user's role.
 *  2. COO_EMAIL / HR_EMAIL from the environment, first time   -> linked to the COO / HR account.
 *  3. Any other verified email                                 -> an access request, pending until
 *                                                                 HR or the COO approves it.
 *
 * Seeded demo users keep their @buzzcrew.example placeholder emails until they
 * are linked to a real address; no provider can verify a .example address, so
 * those placeholders can never be used to sign in.
 */

const PLACEHOLDER = "%@buzzcrew.example";

export type SignInUser = { id: number; employee_id: number; role: Role; name: string; email: string };

export type LoginResult = { kind: "ok"; user: SignInUser } | { kind: "pending" } | { kind: "declined" };

const norm = (e: string) => e.trim().toLowerCase();

function userByEmail(email: string): SignInUser | null {
  const r = db()
    .prepare("SELECT u.id, u.employee_id, u.role, e.name, u.email FROM users u JOIN employees e ON e.id = u.employee_id WHERE lower(u.email) = ? AND e.status != 'left'")
    .get(email) as SignInUser | undefined;
  return r ? { ...r } : null;
}

/** Gives the first still-unlinked account with `role` this email (bootstrap for the COO and HR). */
function bootstrap(email: string): SignInUser | null {
  const role: Role | null = email === norm(process.env.COO_EMAIL ?? "") ? "coo" : email === norm(process.env.HR_EMAIL ?? "") ? "hr" : null;
  if (!role) return null;
  const target = db().prepare("SELECT id, employee_id FROM users WHERE role = ? AND email LIKE ? ORDER BY id LIMIT 1").get(role, PLACEHOLDER) as
    | { id: number; employee_id: number }
    | undefined;
  if (!target) return null; // already linked to someone; changing the env var doesn't hand the account over
  tx(() => {
    db().prepare("UPDATE users SET email = ?, password_hash = '' WHERE id = ?").run(email, target.id);
    db().prepare("UPDATE employees SET email = ? WHERE id = ?").run(email, target.employee_id);
  });
  audit({ actor: "system", action: `Linked ${email} to the ${role.toUpperCase()} account (first sign-in)`, scopes: ["people"], outcome: "executed" });
  return userByEmail(email);
}

export function resolveLogin(id: Identity): LoginResult {
  const email = norm(id.email);
  const user = userByEmail(email) ?? bootstrap(email);
  if (user) return { kind: "ok", user };

  const now = new Date().toISOString();
  const existing = db().prepare("SELECT status FROM access_requests WHERE email = ?").get(email) as { status: string } | undefined;
  if (existing?.status === "declined") return { kind: "declined" };
  if (existing) {
    db().prepare("UPDATE access_requests SET last_seen_at = ?, name = COALESCE(name, ?), provider = ? WHERE email = ?").run(now, id.name, id.provider, email);
  } else {
    db().prepare("INSERT INTO access_requests (email, name, provider, status, created_at, last_seen_at) VALUES (?, ?, ?, 'pending', ?, ?)").run(email, id.name, id.provider, now, now);
    audit({ actor: "system", action: `Access requested by ${email} (${id.provider})`, scopes: ["people"], outcome: "proposed" });
  }
  return { kind: "pending" };
}

/* Approving access (HR and the COO) ------------------------------------------ */

export type AccessRequest = { id: number; email: string; name: string | null; provider: string; status: string; created_at: string; last_seen_at: string };

export type LinkTarget = { id: number; name: string; job_title: string; department: string; avatar: string; linked_email: string | null; role: Role | null };

function assertManager(v: Viewer) {
  if (v.role !== "hr" && v.role !== "coo") throw new AccessDenied("people", v.role);
}

/** Roles a viewer may hand out: HR gives employee access; the COO may also make someone HR. */
export const grantableRoles = (v: Viewer): Role[] => (v.role === "coo" ? ["employee", "hr"] : ["employee"]);

export function listAccessRequests(v: Viewer): AccessRequest[] {
  assertManager(v);
  return db()
    .prepare("SELECT id, email, name, provider, status, created_at, last_seen_at FROM access_requests ORDER BY status = 'pending' DESC, last_seen_at DESC LIMIT 100")
    .all()
    .map((r) => ({ ...(r as AccessRequest) }));
}

export const pendingAccessCount = () => (db().prepare("SELECT COUNT(*) AS n FROM access_requests WHERE status = 'pending'").get() as { n: number }).n;

/** Every employee, with the real email they sign in with (null while still unlinked). */
export function linkTargets(v: Viewer): LinkTarget[] {
  assertManager(v);
  const rows = db()
    .prepare(
      `SELECT e.id, e.name, e.job_title, d.name AS department, e.avatar,
         (SELECT u.email FROM users u WHERE u.employee_id = e.id AND u.email NOT LIKE ? ORDER BY u.id LIMIT 1) AS linked_email,
         (SELECT u.role FROM users u WHERE u.employee_id = e.id ORDER BY u.id LIMIT 1) AS role
       FROM employees e JOIN departments d ON d.id = e.department_id
       WHERE e.status != 'left' ORDER BY linked_email IS NOT NULL, d.name, e.name`,
    )
    .all(PLACEHOLDER) as LinkTarget[];
  return rows.map((r) => ({ ...r }));
}

export function departmentNames(): string[] {
  return (db().prepare("SELECT name FROM departments WHERE name != 'Executive' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
}

export type Approval = { requestId: number; role: Role } & ({ employeeId: number } | { newEmployee: { name: string; title: string; department: string } });

const palette = {
  skin: ["#f1c9a8", "#e9b48f", "#c98f69", "#8d5a3f", "#f6d3b8"],
  hair: ["short", "long", "bun", "curly", "cap"],
  hairColor: ["#1f1a24", "#2a1f1c", "#3b2a22", "#5a2f2a", "#7a4a2c"],
  shirt: ["#6b3f98", "#3f97ab", "#e5bd2e", "#254079", "#eea25c", "#8c62b3"],
};
const pick = <T,>(xs: T[], seed: number) => xs[seed % xs.length];

/** Approves a request: links the verified email to an employee (existing or new) with a role. */
export function approveAccess(v: Viewer, a: Approval): string {
  assertManager(v);
  if (!grantableRoles(v).includes(a.role)) throw new Error(`You can't grant ${a.role.toUpperCase()} access.`);
  const req = db().prepare("SELECT id, email, name, status, password_hash FROM access_requests WHERE id = ?").get(a.requestId) as
    | (AccessRequest & { password_hash: string })
    | undefined;
  if (!req || req.status !== "pending") throw new Error("That request was already handled.");
  if (userByEmail(req.email)) throw new Error("That email already has access.");

  const name = tx(() => {
    let employeeId: number;
    if ("employeeId" in a) {
      const emp = db().prepare("SELECT id, name FROM employees WHERE id = ? AND status != 'left'").get(a.employeeId) as { id: number; name: string } | undefined;
      if (!emp) throw new Error("Pick an employee.");
      employeeId = emp.id;
    } else {
      const n = a.newEmployee.name.trim().slice(0, 80);
      const title = a.newEmployee.title.trim().slice(0, 80);
      if (!n || !title) throw new Error("Give the new employee a name and a job title.");
      const dept = db().prepare("SELECT id FROM departments WHERE name = ?").get(a.newEmployee.department) as { id: number } | undefined;
      if (!dept) throw new Error("Pick a department.");
      const coo = db().prepare("SELECT employee_id FROM users WHERE role = 'coo' ORDER BY id LIMIT 1").get() as { employee_id: number } | undefined;
      const seed = req.id * 7 + n.length;
      const avatar = { skin: pick(palette.skin, seed), hair: pick(palette.hair, seed >> 1), hairColor: pick(palette.hairColor, seed >> 2), shirt: pick(palette.shirt, seed >> 3) };
      const r = db()
        .prepare("INSERT INTO employees (name, email, job_title, department_id, manager_id, hire_date, status, is_sales_agent, avatar) VALUES (?, ?, ?, ?, ?, ?, 'active', 0, ?)")
        .run(n, req.email, title, dept.id, coo?.employee_id ?? null, today(), JSON.stringify(avatar));
      employeeId = Number(r.lastInsertRowid);
    }

    // Reuse the employee's existing (placeholder) account so their history stays attached.
    const account = db().prepare("SELECT id, email FROM users WHERE employee_id = ? ORDER BY email NOT LIKE ? DESC, id LIMIT 1").get(employeeId, PLACEHOLDER) as
      | { id: number; email: string }
      | undefined;
    if (account && !account.email.endsWith("@buzzcrew.example")) throw new Error("That employee already signs in with another email.");
    // A password chosen at sign-up comes along; social sign-ins have none.
    if (account) db().prepare("UPDATE users SET email = ?, role = ?, password_hash = ? WHERE id = ?").run(req.email, a.role, req.password_hash, account.id);
    else db().prepare("INSERT INTO users (email, password_hash, role, employee_id) VALUES (?, ?, ?, ?)").run(req.email, req.password_hash, a.role, employeeId);
    db().prepare("UPDATE employees SET email = ? WHERE id = ?").run(req.email, employeeId);
    db().prepare("UPDATE access_requests SET status = 'approved', decided_at = ?, decided_by = ? WHERE id = ?").run(new Date().toISOString(), v.userId, req.id);
    return (db().prepare("SELECT name FROM employees WHERE id = ?").get(employeeId) as { name: string }).name;
  });

  const msg = `Gave ${name} (${req.email}) ${a.role} access`;
  audit({ actor: "user", viewer: v, action: msg, scopes: ["people"], outcome: "approved" });
  return msg;
}

export function declineAccess(v: Viewer, requestId: number): string {
  assertManager(v);
  const req = db().prepare("SELECT email, status FROM access_requests WHERE id = ?").get(requestId) as { email: string; status: string } | undefined;
  if (!req || req.status !== "pending") throw new Error("That request was already handled.");
  db().prepare("UPDATE access_requests SET status = 'declined', decided_at = ?, decided_by = ? WHERE id = ?").run(new Date().toISOString(), v.userId, requestId);
  const msg = `Declined access for ${req.email}`;
  audit({ actor: "user", viewer: v, action: msg, scopes: ["people"], outcome: "declined" });
  return msg;
}

/** Removes someone's sign-in (they go back to an unlinked placeholder). Can't remove yourself or the COO. */
export function revokeAccess(v: Viewer, employeeId: number): string {
  assertManager(v);
  const u = db().prepare("SELECT id, email, role FROM users WHERE employee_id = ? AND email NOT LIKE ? ORDER BY id LIMIT 1").get(employeeId, PLACEHOLDER) as
    | { id: number; email: string; role: Role }
    | undefined;
  if (!u) throw new Error("That person has no sign-in to remove.");
  if (u.id === v.userId) throw new Error("You can't remove your own access.");
  if (u.role === "coo" || (u.role === "hr" && v.role !== "coo")) throw new Error("Only the COO can remove HR access, and the COO's access can't be removed here.");
  tx(() => {
    db().prepare("UPDATE users SET email = ?, password_hash = '' WHERE id = ?").run(`revoked-${u.id}@buzzcrew.example`, u.id);
    db().prepare("UPDATE employees SET email = ? WHERE id = ?").run(`revoked-e${employeeId}@buzzcrew.example`, employeeId);
    db().prepare("UPDATE access_requests SET status = 'declined', decided_at = ?, decided_by = ? WHERE email = ?").run(new Date().toISOString(), v.userId, u.email);
  });
  const msg = `Removed sign-in for ${u.email}`;
  audit({ actor: "user", viewer: v, action: msg, scopes: ["people"], outcome: "executed" });
  return msg;
}
