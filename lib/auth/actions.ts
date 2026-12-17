"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "../erp/audit";
import { saveRequestDetails, validateDetails } from "./accounts";
import { passwordLogin, signUpWithPassword } from "./password";
import { REQUEST_COOKIE, SESSION_COOKIE, SESSION_TTL_S, homeFor, signSession, verifyRequest } from "./token";

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/sign-in");
}

export type PasswordSignInState = { error: string | null; email: string };

/** Email + password sign-in (see lib/auth/password.ts). */
export async function passwordSignIn(_prev: PasswordSignInState, form: FormData): Promise<PasswordSignInState> {
  const email = String(form.get("email") ?? "").slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email.trim() || !password) return { error: "Enter your email and password.", email };

  const result = await passwordLogin(email, password);
  if (result.kind === "locked") return { error: `Too many wrong attempts. Try again in ${result.minutes} min.`, email };
  if (result.kind === "invalid") return { error: "That email and password don't match.", email };
  if (result.kind === "pending") return { error: "Your sign-up is waiting for HR to approve it. Try again once they have.", email };
  if (result.kind === "declined") return { error: "Your sign-up was declined. Talk to HR if you think that's a mistake.", email };

  const { user } = result;
  await audit({
    actor: "user",
    viewer: { userId: user.id, employeeId: user.employee_id, role: user.role, name: user.name, email: user.email },
    action: "Signed in with email and password",
    scopes: [],
    outcome: "read",
  });
  (await cookies()).set(SESSION_COOKIE, signSession({ uid: user.id, eid: user.employee_id, role: user.role }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_S,
  });
  redirect(homeFor(user.role));
}

export type SignUpState = { error: string | null; done: boolean; name: string; email: string; job_title: string; department: string; about: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sign-up with a password: becomes an access request that HR or the COO approves. */
export async function passwordSignUp(_prev: SignUpState, form: FormData): Promise<SignUpState> {
  const raw = { name: form.get("name"), job_title: form.get("job_title"), department: form.get("department"), about: form.get("about") };
  const email = String(form.get("email") ?? "").trim().slice(0, 200);
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const kept = { name: String(raw.name ?? ""), email, job_title: String(raw.job_title ?? ""), department: String(raw.department ?? ""), about: String(raw.about ?? "") };
  const back = (error: string): SignUpState => ({ error, done: false, ...kept });

  const details = await validateDetails(raw);
  if (typeof details === "string") return back(details);
  if (!EMAIL.test(email)) return back("Enter a valid email address.");
  if (password.length < 8) return back("Use a password of at least 8 characters.");
  if (password.length > 200) return back("That password is too long.");
  if (password !== confirm) return back("The two passwords don't match.");

  const r = await signUpWithPassword(details, email, password);
  if (r.kind === "exists") return back("That email already has an account. Sign in instead.");
  if (r.kind === "already_requested") return back("You've already signed up with that email. The COO will review it soon.");
  return { error: null, done: true, ...kept };
}

export type DetailsState = { error: string | null; saved: boolean };

/** "About you" after a Google (or GitHub / Facebook) sign-up: only the browser that made the request may fill it in. */
export async function saveDetails(_prev: DetailsState, form: FormData): Promise<DetailsState> {
  const email = verifyRequest((await cookies()).get(REQUEST_COOKIE)?.value);
  if (!email) return { error: "This page has expired. Sign up with Google again.", saved: false };
  const details = await validateDetails({ name: form.get("name"), job_title: form.get("job_title"), department: form.get("department"), about: form.get("about") });
  if (typeof details === "string") return { error: details, saved: false };
  if (!(await saveRequestDetails(email, details))) return { error: "Your request was already decided. Try signing in.", saved: false };
  return { error: null, saved: true };
}
