import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Signed session tokens: base64url(JSON payload) + "." + HMAC-SHA256.
 * Shared by proxy.ts (route gating) and the server data layer.
 */

export type Role = "coo" | "hr" | "employee";
export type SessionPayload = { uid: number; eid: number; role: Role; exp: number };

export const SESSION_COOKIE = "bz_session";
export const SESSION_TTL_S = 60 * 60 * 12;

let cached: string | undefined;

function secret(): string {
  if (cached) return cached;
  if (process.env.SESSION_SECRET) return (cached = process.env.SESSION_SECRET);
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production");
  // Development: create a random secret once and keep it next to the database.
  const file = path.join(process.cwd(), "data", ".session-secret");
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, randomBytes(32).toString("hex"));
  }
  return (cached = readFileSync(file, "utf8").trim());
}

const mac = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function signSession(p: Omit<SessionPayload, "exp">): string {
  const payload: SessionPayload = { ...p, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_S };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function verifySession(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(mac(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (p.exp < Date.now() / 1000) return null;
    if (!["coo", "hr", "employee"].includes(p.role)) return null;
    return p;
  } catch {
    return null;
  }
}

/** Signed proof that this browser made the access request for `email` (so it may fill in its details). */
export const REQUEST_COOKIE = "bz_req";
export const REQUEST_TTL_S = 60 * 60 * 24 * 30;

export function signRequest(email: string): string {
  const body = Buffer.from(JSON.stringify({ req: email, exp: Math.floor(Date.now() / 1000) + REQUEST_TTL_S })).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function verifyRequest(token: string | undefined): string | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(mac(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as { req?: unknown; exp?: number };
    return typeof p.req === "string" && (p.exp ?? 0) > Date.now() / 1000 ? p.req : null;
  } catch {
    return null;
  }
}

/** The dashboard each role lands on. */
export const homeFor = (role: Role) => (role === "coo" ? "/coo" : role === "hr" ? "/hr" : "/crew");
