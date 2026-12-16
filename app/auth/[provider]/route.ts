import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, isConfigured, isProvider, randomToken } from "@/lib/auth/oauth";
import { redirectUriFor, setOAuthCookie } from "@/lib/auth/session";

/** GET /auth/google | /auth/github | /auth/facebook: sends the browser to the provider's consent screen. */
export async function GET(req: NextRequest, ctx: RouteContext<"/auth/[provider]">) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) return NextResponse.redirect(new URL("/sign-in?error=unknown_provider", req.url));
  if (!isConfigured(provider)) return NextResponse.redirect(new URL(`/sign-in?error=not_configured&provider=${provider}`, req.url));

  const state = randomToken();
  const verifier = randomToken();
  const res = NextResponse.redirect(authorizeUrl(provider, redirectUriFor(req, provider), state, verifier));
  setOAuthCookie(res, { provider, state, verifier });
  return res;
}
