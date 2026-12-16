import "server-only";
import { createHash, randomBytes } from "node:crypto";

/**
 * Sign-in with Google, GitHub and Facebook (OAuth 2.0 authorization code flow).
 *
 * The only thing we take from a provider is an email address the provider has
 * verified, plus a display name. If there is no verified email, sign-in fails:
 * nobody can get in with an address they don't own.
 *
 * Credentials come from the environment (see .env.example):
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
 *   GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET
 *   FACEBOOK_CLIENT_ID / FACEBOOK_CLIENT_SECRET
 * Redirect URI to register with each provider: <APP_URL>/auth/<provider>/callback
 */

export const PROVIDERS = ["google", "github", "facebook"] as const;
export type Provider = (typeof PROVIDERS)[number];

export const providerLabel: Record<Provider, string> = { google: "Google", github: "GitHub", facebook: "Facebook" };

export const isProvider = (p: string): p is Provider => (PROVIDERS as readonly string[]).includes(p);

/** Why a sign-in failed; the sign-in page turns these into messages. */
export class OAuthError extends Error {
  constructor(
    public code: "not_configured" | "no_email" | "unverified_email" | "provider_error",
    message: string,
  ) {
    super(message);
    this.name = "OAuthError";
  }
}

const FB_API = "https://graph.facebook.com/v21.0";

function creds(p: Provider) {
  const prefix = p.toUpperCase();
  const id = process.env[`${prefix}_CLIENT_ID`];
  const secret = process.env[`${prefix}_CLIENT_SECRET`];
  return id && secret ? { id, secret } : null;
}

export const isConfigured = (p: Provider) => creds(p) !== null;

/** Providers with keys set; the sign-in page only shows these buttons. */
export const configuredProviders = (): Provider[] => PROVIDERS.filter(isConfigured);

export const randomToken = () => randomBytes(32).toString("base64url");
const challenge = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

/** The provider's consent screen URL. `verifier` is the PKCE secret (used by Google). */
export function authorizeUrl(p: Provider, redirectUri: string, state: string, verifier: string): string {
  const c = creds(p);
  if (!c) throw new OAuthError("not_configured", `${providerLabel[p]} sign-in isn't set up yet.`);
  let base: string;
  const q = new URLSearchParams({ client_id: c.id, redirect_uri: redirectUri, state, response_type: "code" });
  switch (p) {
    case "google":
      base = "https://accounts.google.com/o/oauth2/v2/auth";
      q.set("scope", "openid email profile");
      q.set("code_challenge", challenge(verifier));
      q.set("code_challenge_method", "S256");
      q.set("prompt", "select_account");
      break;
    case "github":
      base = "https://github.com/login/oauth/authorize";
      q.set("scope", "read:user user:email");
      q.set("allow_signup", "false");
      break;
    case "facebook":
      base = "https://www.facebook.com/v21.0/dialog/oauth";
      q.set("scope", "email,public_profile");
      break;
  }
  return `${base}?${q}`;
}

export type Identity = { provider: Provider; email: string; name: string | null };

async function json(res: Response, what: string): Promise<Record<string, unknown>> {
  if (!res.ok) throw new OAuthError("provider_error", `${what} failed (${res.status}).`);
  return (await res.json()) as Record<string, unknown>;
}

/** Exchanges the callback code for a token and returns the verified email. */
export async function fetchIdentity(p: Provider, code: string, redirectUri: string, verifier: string): Promise<Identity> {
  const c = creds(p);
  if (!c) throw new OAuthError("not_configured", `${providerLabel[p]} sign-in isn't set up yet.`);

  if (p === "google") {
    const tok = await json(
      await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
      }),
      "Google token exchange",
    );
    const info = await json(
      await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tok.access_token}` } }),
      "Google profile",
    );
    if (!info.email) throw new OAuthError("no_email", "Google didn't share an email address.");
    if (info.email_verified !== true) throw new OAuthError("unverified_email", "That Google email address isn't verified.");
    return { provider: p, email: String(info.email), name: (info.name as string) ?? null };
  }

  if (p === "github") {
    const tok = await json(
      await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri }),
      }),
      "GitHub token exchange",
    );
    if (!tok.access_token) throw new OAuthError("provider_error", "GitHub refused the sign-in.");
    const headers = { Authorization: `Bearer ${tok.access_token}`, Accept: "application/vnd.github+json", "User-Agent": "buzz-crew-erp" };
    const user = await json(await fetch("https://api.github.com/user", { headers }), "GitHub profile");
    const res = await fetch("https://api.github.com/user/emails", { headers });
    if (!res.ok) throw new OAuthError("provider_error", `GitHub emails failed (${res.status}).`);
    const emails = (await res.json()) as { email: string; primary: boolean; verified: boolean }[];
    const pick = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
    if (!pick) throw new OAuthError("unverified_email", "Your GitHub account has no verified email address.");
    return { provider: p, email: pick.email, name: (user.name as string) || (user.login as string) || null };
  }

  // Facebook only returns an email that the account holder has confirmed; phone-only accounts have none.
  const tok = await json(
    await fetch(`${FB_API}/oauth/access_token?${new URLSearchParams({ client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri, code })}`),
    "Facebook token exchange",
  );
  const me = await json(
    await fetch(`${FB_API}/me?${new URLSearchParams({ fields: "id,name,email", access_token: String(tok.access_token) })}`),
    "Facebook profile",
  );
  if (!me.email) throw new OAuthError("no_email", "Facebook didn't share an email address. Use Google or GitHub instead.");
  return { provider: p, email: String(me.email), name: (me.name as string) ?? null };
}
