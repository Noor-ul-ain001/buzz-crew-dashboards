import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { db, tx } from "../erp/db";
import { audit } from "../erp/audit";
import type { SignInUser } from "./accounts";
import type { Role } from "./token";

/**
 * Email + password sign-in for the two staff accounts, the COO and HR.
 * Their credentials live only in the environment (.env.local, never committed):
 *
 *   COO_EMAIL / COO_PASSWORD
 *   HR_EMAIL  / HR_PASSWORD
 *
 * Nothing is stored in the database except the email, which is linked to the
 * COO / HR account on a successful sign-in. Changing the env vars and
 * restarting the server changes the login. Everyone else signs in with
 * Google, GitHub or Facebook.
 */

type StaffRole = Extract<Role, "coo" | "hr">;

const norm = (e: string) => e.trim().toLowerCase();

function staffCreds(role: StaffRole): { email: string; password: string } | null {
  const prefix = role.toUpperCase();
  const email = norm(process.env[`${prefix}_EMAIL`] ?? "");
  const password = process.env[`${prefix}_PASSWORD`] ?? "";
  return email && password ? { email, password } : null;
}

export const passwordSignInEnabled = () => staffCreds("coo") !== null || staffCreds("hr") !== null;

/** Constant-time string comparison (hashing first makes the lengths equal). */
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/* Brute-force brake: 5 wrong passwords for an email lock it for 15 minutes (per server process). */
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const g = globalThis as { __bzLoginFails?: Map<string, { n: number; until: number }> };
const fails = (g.__bzLoginFails ??= new Map());

export type PasswordLogin = { kind: "ok"; user: SignInUser } | { kind: "invalid" } | { kind: "locked"; minutes: number };

export function passwordLogin(rawEmail: string, password: string): PasswordLogin {
  const email = norm(rawEmail);
  const now = Date.now();
  const f = fails.get(email);
  if (f && f.until > now) return { kind: "locked", minutes: Math.ceil((f.until - now) / 60_000) };

  let role: StaffRole | null = null;
  for (const r of ["coo", "hr"] as const) {
    const c = staffCreds(r);
    // Compare both fields every time so a wrong email takes as long as a wrong password.
    const ok = c !== null && same(email, c.email) && same(password, c.password);
    if (ok) role = r;
  }

  if (!role) {
    const n = f && f.until !== 0 ? 1 : (f?.n ?? 0) + 1; // an expired lock starts the count again
    fails.set(email, { n, until: n >= MAX_FAILS ? now + LOCK_MS : 0 });
    if (n >= MAX_FAILS) audit({ actor: "system", action: `Password sign-in locked for ${email} after ${n} failed attempts`, scopes: ["people"], outcome: "declined" });
    return { kind: "invalid" };
  }
  fails.delete(email);

  const user = linkStaffAccount(role, email);
  return user ? { kind: "ok", user } : { kind: "invalid" };
}

/** Points the COO / HR account at the configured email (first sign-in, or after the env var changed). */
function linkStaffAccount(role: StaffRole, email: string): SignInUser | null {
  const find = () =>
    db()
      .prepare(
        `SELECT u.id, u.employee_id, u.role, e.name, u.email FROM users u JOIN employees e ON e.id = u.employee_id
         WHERE u.role = ? AND e.status != 'left' ORDER BY lower(u.email) = ? DESC, u.id LIMIT 1`,
      )
      .get(role, email) as SignInUser | undefined;

  const account = find();
  if (!account) return null;
  if (norm(account.email) !== email) {
    const taken = db().prepare("SELECT id FROM users WHERE lower(email) = ? AND id != ?").get(email, account.id);
    if (taken) {
      console.error(`[auth] ${role.toUpperCase()}_EMAIL ${email} already belongs to another account; not linking it.`);
      return null;
    }
    tx(() => {
      db().prepare("UPDATE users SET email = ? WHERE id = ?").run(email, account.id);
      db().prepare("UPDATE employees SET email = ? WHERE id = ?").run(email, account.employee_id);
    });
    audit({ actor: "system", action: `Linked ${email} to the ${role.toUpperCase()} account (password sign-in)`, scopes: ["people"], outcome: "executed" });
  }
  const u = find();
  return u ? { ...u } : null;
}
