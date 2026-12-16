import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, homeFor, verifySession, type Role } from "./lib/auth/token";

/**
 * Role-based route gating. Each workspace belongs to one role; signed-out
 * visitors go to sign-in and other roles go back to their own workspace.
 * The data layer checks access again on every read, so this is the first
 * of two locks, not the only one.
 */

const areas: [prefix: string, role: Role][] = [
  ["/coo", "coo"],
  ["/api/coo", "coo"],
  ["/hr", "hr"],
  ["/crew", "employee"],
  ["/api/hr", "hr"],
  ["/api/crew", "employee"],
];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if ((pathname === "/sign-in" || pathname === "/sign-up") && session) return NextResponse.redirect(new URL(homeFor(session.role), req.url));

  const area = areas.find(([p]) => pathname === p || pathname.startsWith(`${p}/`));
  if (!area) return NextResponse.next();

  const isApi = pathname.startsWith("/api/");
  if (!session) {
    return isApi ? NextResponse.json({ error: "Not signed in" }, { status: 401 }) : NextResponse.redirect(new URL("/sign-in", req.url));
  }
  if (session.role !== area[1]) {
    return isApi ? NextResponse.json({ error: "Forbidden" }, { status: 403 }) : NextResponse.redirect(new URL(homeFor(session.role), req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/sign-in", "/sign-up", "/coo/:path*", "/hr/:path*", "/crew/:path*", "/api/coo/:path*", "/api/hr/:path*", "/api/crew/:path*"],
};
