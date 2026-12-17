import { NextResponse, type NextRequest } from "next/server";
import { resolveLogin } from "@/lib/auth/accounts";
import { fetchIdentity, isProvider, OAuthError, providerLabel } from "@/lib/auth/oauth";
import { OAUTH_COOKIE, readOAuthCookie, redirectUriFor, setSessionCookie } from "@/lib/auth/session";
import { REQUEST_COOKIE, REQUEST_TTL_S, homeFor, signRequest } from "@/lib/auth/token";
import { audit } from "@/lib/erp/audit";

/** GET /auth/<provider>/callback: the provider sends the browser back here with a one-time code. */
export async function GET(req: NextRequest, ctx: RouteContext<"/auth/[provider]/callback">) {
  const { provider } = await ctx.params;
  const back = (query: string) => {
    const res = NextResponse.redirect(new URL(`/sign-in?${query}`, req.url));
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/auth" });
    return res;
  };

  if (!isProvider(provider)) return back("error=unknown_provider");
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return back("error=cancelled"); // the person pressed "Cancel" on the provider's screen

  const saved = readOAuthCookie(req);
  const code = q.get("code");
  // The state must match the one we set before leaving: stops forged callbacks (CSRF).
  if (!saved || saved.provider !== provider || !code || saved.state !== q.get("state")) return back("error=expired");

  try {
    const identity = await fetchIdentity(provider, code, redirectUriFor(req, provider), saved.verifier);
    const result = await resolveLogin(identity);
    if (result.kind === "pending") {
      // Off to "About you": a signed cookie proves this browser made the request, so it may fill in the details.
      const email = identity.email.toLowerCase();
      const res = NextResponse.redirect(new URL(`/sign-up?notice=pending&email=${encodeURIComponent(email)}`, req.url));
      res.cookies.delete({ name: OAUTH_COOKIE, path: "/auth" });
      res.cookies.set(REQUEST_COOKIE, signRequest(email), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: REQUEST_TTL_S });
      return res;
    }
    if (result.kind === "declined") return back("error=declined");

    const { user } = result;
    await audit({
      actor: "user",
      viewer: { userId: user.id, employeeId: user.employee_id, role: user.role, name: user.name, email: user.email },
      action: `Signed in with ${providerLabel[provider]}`,
      scopes: [],
      outcome: "read",
    });
    const res = NextResponse.redirect(new URL(homeFor(user.role), req.url));
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/auth" });
    setSessionCookie(res, user);
    return res;
  } catch (e) {
    const code = e instanceof OAuthError ? e.code : "provider_error";
    if (!(e instanceof OAuthError)) console.error(`[auth] ${provider} sign-in failed`, e);
    return back(`error=${code}&provider=${provider}`);
  }
}
