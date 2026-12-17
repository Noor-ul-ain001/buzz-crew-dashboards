import "server-only";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db, tx } from "../erp/db";
import { audit } from "../erp/audit";
import { notifyAccessRequest, type RequestDetails, type SignInUser } from "./accounts";
import type { Role } from "./token";

/**
 * Email + password sign-in. Credentials live only in the environment
 * (.env.local / Vercel env vars, never committed):
 *
 *   COO_EMAIL / COO_PASSWORD
 *   HR_EMAIL  / HR_PASSWORD
 *   CREW_LOGINS = email:password,email:password,...   (employees)
 *
 * An employee login is matched to their account by the part before the "@":
 * samreen@anything.com is the employee seeded as samreen@buzzcrew.example
 * (see emailFor() in lib/erp/seed.ts). Once linked, the account keeps that email.
 *
 * Nothing is stored in the database for these env logins except the email,
 * which is linked to the account on a successful sign-in.
 *
 * Anyone else can sign up with a password (stored as a scrypt hash). The sign-up
 * waits as an access request until HR or the COO approves it on the Access page.
 * Google, GitHub and Facebook also work once their keys are set.
 */

type StaffRole = Extract<Role, "coo" | "hr">;

const norm = (e: string) => e.trim().toLowerCase();

function staffCreds(role: StaffRole): { email: string; password: string } | null {
  const prefix = role.toUpperCase();
  const email = norm(process.env[`${prefix}_EMAIL`] ?? "");
  const password = process.env[`${prefix}_PASSWORD`] ?? "";
  return email && password ? { email, password } : null;
}

/** Employee logins from CREW_LOGINS ("email:password" pairs, comma-separated). */
function crewCreds(): { email: string; password: string }[] {
  return (process.env.CREW_LOGINS ?? "")
    .split(",")
    .map((pair) => {
      const i = pair.indexOf(":");
      return i < 0 ? null : { email: norm(pair.slice(0, i)), password: pair.slice(i + 1).trim() };
    })
    .filter((c): c is { email: string; password: string } => !!c && c.email.includes("@") && c.password.length > 0);
}

/** Constant-time string comparison (hashing first makes the lengths equal). */
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/* Brute-force brake: 5 wrong passwords for an email lock it for 15 minutes (per server process). */
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const g = globalThis as { __bzLoginFails?: Map<string, { n: number; until: number }> };
const fails = (g.__bzLoginFails ??= new Map());

/**
 * Links every env login to its account. Run once per server process before reading a session,
 * because each process may have its own database (on Vercel every instance has a fresh copy in /tmp):
 * a sign-in on one instance must still be recognised on the others.
 */
export async function syncEnvLogins() {
  const sig = JSON.stringify([staffCreds("coo")?.email, staffCreds("hr")?.email, crewCreds().map((c) => c.email)]);
  const gs = globalThis as { __bzLoginSync?: string };
  if (gs.__bzLoginSync === sig) return;
  for (const r of ["coo", "hr"] as const) {
    const c = staffCreds(r);
    if (c) await linkStaffAccount(r, c.email);
  }
  for (const c of crewCreds()) await linkCrewAccount(c.email);
  gs.__bzLoginSync = sig;
}

/* Stored passwords: "scrypt$<salt>$<hash>". */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("base64url");
  return `scrypt$${salt}$${scryptSync(password, salt, 32).toString("base64url")}`;
}

function checkPassword(password: string, stored: string): boolean {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = scryptSync(password, salt, want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Used for unknown emails so a wrong email takes as long as a wrong password. */
const DUMMY_HASH = hashPassword(randomBytes(12).toString("hex"));

export type PasswordLogin =
  | { kind: "ok"; user: SignInUser }
  | { kind: "invalid" }
  | { kind: "locked"; minutes: number }
  | { kind: "pending" }
  | { kind: "declined" };

export async function passwordLogin(rawEmail: string, password: string): Promise<PasswordLogin> {
  const email = norm(rawEmail);
  const now = Date.now();
  const f = fails.get(email);
  if (f && f.until > now) return { kind: "locked", minutes: Math.ceil((f.until - now) / 60_000) };

  let role: Role | null = null;
  for (const r of ["coo", "hr"] as const) {
    const c = staffCreds(r);
    // Compare both fields every time so a wrong email takes as long as a wrong password.
    const ok = c !== null && same(email, c.email) && same(password, c.password);
    if (ok) role = r;
  }
  for (const c of crewCreds()) {
    const ok = same(email, c.email) && same(password, c.password);
    if (ok && !role) role = "employee";
  }

  if (!role) {
    // Not an env login: someone who signed up with a password.
    const stored = await storedLogin(email, password);
    if (stored) {
      fails.delete(email);
      return stored;
    }
    const n = f && f.until !== 0 ? 1 : (f?.n ?? 0) + 1; // an expired lock starts the count again
    fails.set(email, { n, until: n >= MAX_FAILS ? now + LOCK_MS : 0 });
    if (n >= MAX_FAILS) await audit({ actor: "system", action: `Password sign-in locked for ${email} after ${n} failed attempts`, scopes: ["people"], outcome: "declined" });
    return { kind: "invalid" };
  }
  fails.delete(email);

  const user = role === "employee" ? await linkCrewAccount(email) : await linkStaffAccount(role, email);
  return user ? { kind: "ok", user } : { kind: "invalid" };
}

/** Points the COO / HR account at the configured email (first sign-in, or after the env var changed). */
async function linkStaffAccount(role: StaffRole, email: string): Promise<SignInUser | null> {
  const find = async () =>
    await db()
      .prepare(
        `SELECT u.id, u.employee_id, u.role, e.name, u.email FROM users u JOIN employees e ON e.id = u.employee_id
         WHERE u.role = ? AND e.status != 'left' ORDER BY lower(u.email) = ? DESC, u.id LIMIT 1`,
      )
      .get(role, email) as SignInUser | undefined;

  const account = await find();
  if (!account) return null;
  if (norm(account.email) !== email) {
    const taken = await db().prepare("SELECT id FROM users WHERE lower(email) = ? AND id != ?").get(email, account.id);
    if (taken) {
      console.error(`[auth] ${role.toUpperCase()}_EMAIL ${email} already belongs to another account; not linking it.`);
      return null;
    }
    await tx(async () => {
      await db().prepare("UPDATE users SET email = ? WHERE id = ?").run(email, account.id);
      await db().prepare("UPDATE employees SET email = ? WHERE id = ?").run(email, account.employee_id);
    });
    await audit({ actor: "system", action: `Linked ${email} to the ${role.toUpperCase()} account (password sign-in)`, scopes: ["people"], outcome: "executed" });
  }
  const u = await find();
  return u ? { ...u } : null;
}

/** Finds the employee account for a crew login: already linked to this email, else the seeded placeholder. */
async function linkCrewAccount(email: string): Promise<SignInUser | null> {
  const q = async (e: string) =>
    await db()
      .prepare(
        `SELECT u.id, u.employee_id, u.role, e.name, u.email FROM users u JOIN employees e ON e.id = u.employee_id
         WHERE lower(u.email) = ? AND u.role = 'employee' AND e.status != 'left'`,
      )
      .get(e) as SignInUser | undefined;

  const linked = await q(email);
  if (linked) return { ...linked };
  const placeholder = await q(`${email.split("@")[0]}@buzzcrew.example`);
  if (!placeholder) {
    console.error(`[auth] CREW_LOGINS has ${email}, but no unlinked employee account matches "${email.split("@")[0]}".`);
    return null;
  }
  if (await db().prepare("SELECT 1 FROM users WHERE lower(email) = ?").get(email)) return null; // email belongs to a COO / HR account
  await tx(async () => {
    await db().prepare("UPDATE users SET email = ? WHERE id = ?").run(email, placeholder.id);
    await db().prepare("UPDATE employees SET email = ? WHERE id = ?").run(email, placeholder.employee_id);
  });
  await audit({ actor: "system", action: `Linked ${email} to ${placeholder.name}'s account (password sign-in)`, scopes: ["people"], outcome: "executed" });
  const u = await q(email);
  return u ? { ...u } : null;
}

/** A password saved at sign-up: an approved account, or a request still waiting for HR. */
async function storedLogin(email: string, password: string): Promise<PasswordLogin | null> {
  const user = await db()
    .prepare(
      `SELECT u.id, u.employee_id, u.role, e.name, u.email, u.password_hash FROM users u JOIN employees e ON e.id = u.employee_id
       WHERE lower(u.email) = ? AND u.password_hash != '' AND e.status != 'left'`,
    )
    .get(email) as (SignInUser & { password_hash: string }) | undefined;
  if (user) {
    if (!checkPassword(password, user.password_hash)) return null;
    return { kind: "ok", user: { id: user.id, employee_id: user.employee_id, role: user.role, name: user.name, email: user.email } };
  }
  const req = await db().prepare("SELECT status, password_hash FROM access_requests WHERE email = ? AND password_hash != ''").get(email) as
    | { status: string; password_hash: string }
    | undefined;
  if (!checkPassword(password, req?.password_hash ?? DUMMY_HASH) || !req) return null;
  return req.status === "declined" ? { kind: "declined" } : { kind: "pending" }; // approved requests have a user row
}

export type SignUpResult = { kind: "requested" } | { kind: "exists" } | { kind: "already_requested" };

/** Saves a sign-up as an access request for HR / the COO to approve. */
export async function signUpWithPassword(d: RequestDetails, rawEmail: string, password: string): Promise<SignUpResult> {
  const name = d.name;
  const email = norm(rawEmail);
  const taken =
    await db().prepare("SELECT 1 FROM users WHERE lower(email) = ?").get(email) ||
    [staffCreds("coo"), staffCreds("hr"), ...crewCreds()].some((c) => c?.email === email);
  if (taken) return { kind: "exists" };
  if (await db().prepare("SELECT 1 FROM access_requests WHERE email = ?").get(email)) return { kind: "already_requested" };
  const now = new Date().toISOString();
  await db()
    .prepare(
      "INSERT INTO access_requests (email, name, provider, status, created_at, last_seen_at, password_hash, job_title, department, about) VALUES (?, ?, 'password', 'pending', ?, ?, ?, ?, ?, ?)",
    )
    .run(email, name, now, now, hashPassword(password), d.job_title, d.department, d.about || null);
  await audit({ actor: "system", action: `Access requested by ${name} (${email}) with a password`, scopes: ["people"], outcome: "proposed" });
  await notifyAccessRequest(name, email, "password", `${d.job_title}, ${d.department}`);
  return { kind: "requested" };
}
