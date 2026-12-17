"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { passwordSignIn, passwordSignUp, saveDetails, type DetailsState, type PasswordSignInState, type SignUpState } from "@/lib/auth/actions";
import { FacebookIcon, GitHubIcon, GoogleIcon } from "./decor";

/*
 * Sign-in: email + password (lib/auth/password.ts). Sign-up: who you are (name,
 * position, department) plus email and password, saved as an access request the
 * COO (or HR) approves. After a Google sign-up the same details are asked next.
 * Google, GitHub and Facebook buttons only show once their keys are set; we
 * only accept an email address the provider has verified.
 */

const allProviders = [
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
      return `${who} sign-in isn't set up. Use your email and password.`;
    case "no_email":
      return `${who} didn't share an email address with us. Use your email and password instead.`;
    case "unverified_email":
      return `${who} says that email address isn't verified yet. Verify it there, or use your email and password.`;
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

const field =
  "h-[48px] w-full rounded-full border border-[var(--bz-violet)]/15 bg-white/80 px-5 text-[0.95rem] font-semibold text-[var(--bz-violet)] outline-none placeholder:text-[var(--bz-muted)] focus:border-[var(--bz-plum)]";
const submit = "bz-button bz-display h-[50px] w-full rounded-full text-[1.05rem] font-semibold text-white disabled:opacity-60";

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-2xl bg-[#c0563f]/10 px-4 py-2.5 text-[0.82rem] font-bold text-[#a3402c]">
      {children}
    </p>
  );
}

function Input({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block min-w-0">
      <span className="sr-only">{label}</span>
      <input {...props} placeholder={label} className={field} />
    </label>
  );
}

/** A password field with an eye button that shows or hides what was typed. */
function PasswordInput({ label, ...props }: { label: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <label className="relative block min-w-0">
      <span className="sr-only">{label}</span>
      <input {...props} type={shown ? "text" : "password"} placeholder={label} className={`${field} pr-12`} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        title={shown ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-full text-[var(--bz-muted)] transition-colors hover:text-[var(--bz-violet)] focus-visible:text-[var(--bz-violet)] focus-visible:outline-none"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {shown ? null : <path d="M4 4l16 16" />}
        </svg>
      </button>
    </label>
  );
}

/** Name, position, department and a line about yourself: what the COO sees before approving. */
function AboutFields({ departments, v }: { departments: string[]; v: { name: string; job_title: string; department: string; about: string } }) {
  return (
    <>
      <Input label="Full name" name="name" autoComplete="name" required maxLength={80} defaultValue={v.name} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Position, e.g. Designer" name="job_title" autoComplete="organization-title" required maxLength={80} defaultValue={v.job_title} />
        <label className="block min-w-0">
          <span className="sr-only">Department</span>
          <select name="department" required defaultValue={v.department} className={`${field} appearance-none ${v.department ? "" : "text-[var(--bz-muted)]"}`}>
            <option value="" disabled>
              Department
            </option>
            {departments.map((d) => (
              <option key={d} value={d} className="text-[var(--bz-violet)]">
                {d}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Input label="A line about you (optional)" name="about" maxLength={300} defaultValue={v.about} />
    </>
  );
}

export type PendingRequest = { email: string; name: string; job_title: string; department: string; about: string };

/** Straight after a Google sign-up: tell the COO who you are. */
function AboutYou({ request, departments }: { request: PendingRequest; departments: string[] }) {
  const [state, action, busy] = useActionState<DetailsState, FormData>(saveDetails, { error: null, saved: false });
  if (state.saved) return <Pending email={request.email} />;
  return (
    <div className="flex flex-col">
      <h2 className="bz-display text-center text-[1.35rem] font-semibold text-[var(--bz-violet)]">Tell us who you are</h2>
      <p className="mb-3 mt-1 text-center text-[0.84rem] font-semibold leading-relaxed text-[var(--bz-muted)]">
        Signed up as <b className="text-[var(--bz-plum)]">{request.email}</b>. The COO checks these details before letting you in.
      </p>
      <form action={action} className="flex flex-col gap-3">
        <AboutFields departments={departments} v={request} />
        {state.error ? <Alert>{state.error}</Alert> : null}
        <button type="submit" disabled={busy} className={submit}>
          {busy ? "Sending…" : request.job_title ? "Update my request" : "Send my request"}
        </button>
      </form>
    </div>
  );
}

/** "Waiting for approval", after signing up or when a social sign-in is pending. */
function Pending({ email }: { email: string | null }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-[#e5bd2e]/30 text-2xl" aria-hidden="true">
        ⏳
      </span>
      <h2 className="bz-display mt-3 text-[1.35rem] font-semibold text-[var(--bz-violet)]">Waiting for approval</h2>
      <p className="mt-2 text-[0.88rem] font-semibold leading-relaxed text-[var(--bz-muted)]">
        {email ? (
          <>
            We&apos;ve got your request for <b className="text-[var(--bz-plum)]">{email}</b>.{" "}
          </>
        ) : null}
        The COO will review who you are and approve your account. Once they do, sign in the same way you signed up.
      </p>
      <Link href="/sign-in" className="bz-button bz-display mt-5 grid h-[50px] w-full place-items-center rounded-full text-[1.1rem] font-semibold text-white">
        Back to sign in
      </Link>
    </div>
  );
}

export type AuthQuery = { error: string | null; provider: string | null; notice: string | null; email: string | null };

export type CurrentUser = { name: string; role: string; home: string } | null;

export function AuthForm({
  mode,
  providers,
  query,
  current,
  departments = [],
  request = null,
}: {
  mode: "sign-in" | "sign-up";
  providers: string[];
  query: AuthQuery;
  current: CurrentUser;
  departments?: string[];
  request?: PendingRequest | null;
}) {
  const error = message(query.error, query.provider);
  const social = allProviders.filter((p) => providers.includes(p.id));

  if (query.notice === "pending") return request && departments.length ? <AboutYou request={request} departments={departments} /> : <Pending email={query.email} />;

  return (
    <div className="flex flex-col">
      {current ? (
        <div className="mb-3 rounded-2xl bg-[var(--bz-violet)]/[0.06] px-4 py-2.5 text-center text-[0.82rem] font-semibold text-[var(--bz-violet)]">
          You&apos;re signed in as <b>{current.name}</b> ({current.role}).{" "}
          <Link href={current.home} className="font-extrabold text-[var(--bz-plum)] hover:underline">
            Go to your dashboard
          </Link>
          <span className="block text-[0.74rem] text-[var(--bz-muted)]">{mode === "sign-in" ? "Or sign in below as someone else." : "Signing up won't sign you out."}</span>
        </div>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}

      {mode === "sign-in" ? <SignInForm /> : <SignUpForm departments={departments} />}

      {social.length > 0 ? (
        <>
          <p className="mt-4 text-center text-[0.74rem] font-extrabold uppercase tracking-wider text-[var(--bz-muted)]">or</p>
          <div className="mt-3 flex flex-col gap-3">
            {social.map((p) => (
              // A full navigation (not a client-side Link): the route handler redirects to the provider.
              <a
                key={p.id}
                href={`/auth/${p.id}`}
                className="bz-social flex h-[50px] items-center justify-center gap-3 rounded-full px-5 text-[0.95rem] font-extrabold text-[var(--bz-violet)]"
              >
                {p.icon}
                {p.label}
              </a>
            ))}
          </div>
        </>
      ) : null}

      <p className="mt-4 text-center text-[0.9rem] font-semibold text-[var(--bz-muted)] sm:mt-5 sm:text-[0.98rem]">
        {mode === "sign-in" ? "New to the crew?" : "Already approved?"}{" "}
        <Link href={mode === "sign-in" ? "/sign-up" : "/sign-in"} className="font-extrabold text-[var(--bz-plum)] hover:underline">
          {mode === "sign-in" ? "Sign up" : "Sign in"}
        </Link>
      </p>
    </div>
  );
}

const signInStart: PasswordSignInState = { error: null, email: "" };

function SignInForm() {
  const [state, action, busy] = useActionState(passwordSignIn, signInStart);
  return (
    <form action={action} className="mt-1 flex flex-col gap-3">
      <Input label="Email" name="email" type="email" autoComplete="username" required defaultValue={state.email} />
      <PasswordInput label="Password" name="password" autoComplete="current-password" required />
      {state.error ? <Alert>{state.error}</Alert> : null}
      <button type="submit" disabled={busy} className={submit}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

const signUpStart: SignUpState = { error: null, done: false, name: "", email: "", job_title: "", department: "", about: "" };

function SignUpForm({ departments }: { departments: string[] }) {
  const [state, action, busy] = useActionState(passwordSignUp, signUpStart);
  if (state.done) return <Pending email={state.email} />;
  return (
    <form action={action} className="mt-1 flex flex-col gap-3">
      <AboutFields key={state.error ?? ""} departments={departments} v={state} />
      <Input label="Email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      <PasswordInput label="Password (8+ characters)" name="password" autoComplete="new-password" required minLength={8} />
      <PasswordInput label="Confirm password" name="confirm" autoComplete="new-password" required minLength={8} />
      {state.error ? <Alert>{state.error}</Alert> : null}
      <button type="submit" disabled={busy} className={submit}>
        {busy ? "Sending…" : "Request access"}
      </button>
      <p className="text-center text-[0.74rem] font-semibold leading-relaxed text-[var(--bz-muted)]">The COO approves new accounts before you can sign in. Signing up with Google? You&apos;ll add these details next.</p>
    </form>
  );
}
