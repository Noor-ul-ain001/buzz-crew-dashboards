import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/token";

/** Clears the session cookie and goes to sign-in. Used when a session is no longer valid. */
export function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/sign-in", req.url));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
