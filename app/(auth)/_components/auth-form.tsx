"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { passwordSignIn, type PasswordSignInState } from "@/lib/auth/actions";
import { FacebookIcon, GitHubIcon, GoogleIcon } from "./decor";

/*
 * The COO and HR sign in with the email and password set for them in the
 * environment (lib/auth/password.ts). Everyone else uses Google, GitHub or
 * Facebook: we only accept an email address the provider has verified, so
 * nobody can get in with an address they don't own.
 */

const providers = [
  { id: "google", label: "Continue with Google", icon: <GoogleIcon /> },
  { id: "github", label: "Continue with GitHub", icon: <GitHubIcon /> },
  { id: "facebook", label: "Continue with Facebook", icon: <FacebookIcon /> },
] as const;

const names: Record<string, string> = { google: "Google", github: "GitHub", facebook: "Facebook" };

function message(error: string | null, provider: string | null): string | null {
  const who = (provider && names[provider]) || "That provider";
  switch (error) {
    case null:
      return null;
    case "not_configured":
      return `${who} sign-in isn't set up yet. Ask your admin, or use another option.`;
    case "no_email":
      return `${who} didn't share an email address with us. Use Google or GitHub instead.`;
    case "unverified_email":
      return `${who} says that email address isn't verified yet. Verify it there, or use another option.`;
    case "declined":
      return "Your access request was declined. Talk to HR if you think that's a mistake.";
    case "cancelled":
      return "Sign-in was cancelled.";
    case "expired":
      return "That sign-in took too long or came from another tab. Please try again.";
    default:
      return `${who} sign-in didn't work. Please try again.`;
  }
}

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const q = useSearchParams();
  const pending = q.get("notice") === "pending";
  const pendingEmail = q.get("email");
  const error = message(q.get("error"), q.get("provider"));

  if (pending) {
    return (
      <div className="flex flex-col items-center text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-[#e5bd2e]/30 text-2xl" aria-hidden="true">
          ⏳
        </span>
        <h2 className="bz-display mt-3 text-[1.35rem] font-semibold text-[var(--bz-violet)]">Waiting for approval</h2>
        <p className="mt-2 text-[0.88rem] font-semibold leading-relaxed text-[var(--bz-muted)]">
          {pendingEmail ? (
            <>
              <b className="text-[var(--bz-plum)]">{pendingEmail}</b> is verified.{" "}
            </>
          ) : null}
          HR has your request. Once they link you to your employee profile, sign in again with the same account.
        </p>
        <Link href="/sign-in" className="bz-button bz-display mt-5 grid h-[50px] w-full place-items-center rounded-full text-[1.1rem] font-semibold text-white">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <p className="text-center text-[0.88rem] font-semibold leading-relaxed text-[var(--bz-muted)]">
        {mode === "sign-in"
          ? "COO and HR: use your email and password. Crew: use the Google, GitHub or Facebook account with your work email."
          : "Sign up with a verified email. HR approves new accounts before you can get in."}
      </p>

      {error ? (
        <p role="alert" className="mt-4 rounded-2xl bg-[#c0563f]/10 px-4 py-2.5 text-[0.82rem] font-bold text-[#a3402c]">
          {error}
        </p>
      ) : null}

      {mode === "sign-in" ? <PasswordForm /> : null}

      <div className="mt-5 flex flex-col gap-3">
        {providers.map((p) => (
          // A full navigation (not a client-side Link): the route handler redirects to the provider.
          <a
            key={p.id}
            href={`/auth/${p.id}`}
            className="bz-social flex h-[52px] items-center justify-center gap-3 rounded-full px-5 text-[0.95rem] font-extrabold text-[var(--bz-violet)]"
          >
            {p.icon}
            {p.label}
          </a>
        ))}
      </div>

      <p className="mt-4 text-center text-[0.74rem] font-semibold leading-relaxed text-[var(--bz-muted)]">
        {mode === "sign-in" ? "Crew members: we only use your verified email address and name." : "We only use your verified email address and name. No passwords are stored."}
      </p>

      <p className="mt-4 text-center text-[0.9rem] font-semibold text-[var(--bz-muted)] sm:mt-6 sm:text-[0.98rem]">
        {mode === "sign-in" ? "New to the crew?" : "Already approved?"}{" "}
        <Link href={mode === "sign-in" ? "/sign-up" : "/sign-in"} className="font-extrabold text-[var(--bz-plum)] hover:underline">
          {mode === "sign-in" ? "Request access" : "Sign in"}
        </Link>
      </p>
    </div>
  );
}

const initial: PasswordSignInState = { error: null, email: "" };

/** COO and HR: email + password. */
function PasswordForm() {
  const [state, action, busy] = useActionState(passwordSignIn, initial);
  const field =
    "h-[50px] w-full rounded-full border border-[var(--bz-violet)]/15 bg-white/80 px-5 text-[0.95rem] font-semibold text-[var(--bz-violet)] outline-none placeholder:text-[var(--bz-muted)] focus:border-[var(--bz-plum)]";
  return (
    <>
      <form action={action} className="mt-5 flex flex-col gap-3">
        <p className="text-center text-[0.74rem] font-extrabold uppercase tracking-wider text-[var(--bz-muted)]">COO &amp; HR</p>
        <label className="sr-only" htmlFor="bz-email">
          Email
        </label>
        <input id="bz-email" name="email" type="email" autoComplete="username" required placeholder="Email" defaultValue={state.email} className={field} />
        <label className="sr-only" htmlFor="bz-password">
          Password
        </label>
        <input id="bz-password" name="password" type="password" autoComplete="current-password" required placeholder="Password" className={field} />
        {state.error ? (
          <p role="alert" className="rounded-2xl bg-[#c0563f]/10 px-4 py-2.5 text-[0.82rem] font-bold text-[#a3402c]">
            {state.error}
          </p>
        ) : null}
        <button type="submit" disabled={busy} className="bz-button bz-display h-[50px] w-full rounded-full text-[1.05rem] font-semibold text-white disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="mt-5 text-center text-[0.74rem] font-extrabold uppercase tracking-wider text-[var(--bz-muted)]">Crew</p>
    </>
  );
}
