import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_TTL_S, signSession, type Role } from "./token";

/* Cookie helpers for the OAuth route handlers. */

export const OAUTH_COOKIE = "bz_oauth";

const secure = process.env.NODE_ENV === "production";

/** Where providers send people back: <APP_URL or this request's origin>/auth/<provider>/callback. */
export const redirectUriFor = (req: NextRequest, provider: string) => `${process.env.APP_URL?.replace(/\/$/, "") ?? req.nextUrl.origin}/auth/${provider}/callback`;

export function setOAuthCookie(res: NextResponse, value: { provider: string; state: string; verifier: string }) {
  res.cookies.set(OAUTH_COOKIE, JSON.stringify(value), { httpOnly: true, sameSite: "lax", secure, path: "/auth", maxAge: 600 });
}

export function readOAuthCookie(req: NextRequest): { provider: string; state: string; verifier: string } | null {
  try {
    const raw = req.cookies.get(OAUTH_COOKIE)?.value;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: NextResponse, u: { id: number; employee_id: number; role: Role }) {
  res.cookies.set(SESSION_COOKIE, signSession({ uid: u.id, eid: u.employee_id, role: u.role }), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_TTL_S });
}
