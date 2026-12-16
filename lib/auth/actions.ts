"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "../erp/audit";
import { passwordLogin, signUpWithPassword } from "./password";
import { SESSION_COOKIE, SESSION_TTL_S, homeFor, signSession } from "./token";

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

  const result = passwordLogin(email, password);
  if (result.kind === "locked") return { error: `Too many wrong attempts. Try again in ${result.minutes} min.`, email };
  if (result.kind === "invalid") return { error: "That email and password don't match.", email };
  if (result.kind === "pending") return { error: "Your sign-up is waiting for HR to approve it. Try again once they have.", email };
  if (result.kind === "declined") return { error: "Your sign-up was declined. Talk to HR if you think that's a mistake.", email };

  const { user } = result;
  audit({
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

export type SignUpState = { error: string | null; done: boolean; name: string; email: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sign-up with a password: becomes an access request that HR or the COO approves. */
export async function passwordSignUp(_prev: SignUpState, form: FormData): Promise<SignUpState> {
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const email = String(form.get("email") ?? "").trim().slice(0, 200);
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const back = (error: string): SignUpState => ({ error, done: false, name, email });

  if (!name) return back("Enter your name.");
  if (!EMAIL.test(email)) return back("Enter a valid email address.");
  if (password.length < 8) return back("Use a password of at least 8 characters.");
  if (password.length > 200) return back("That password is too long.");
  if (password !== confirm) return back("The two passwords don't match.");

  const r = signUpWithPassword(name, email, password);
  if (r.kind === "exists") return back("That email already has an account. Sign in instead.");
  if (r.kind === "already_requested") return back("You've already signed up with that email. HR will approve it soon.");
  return { error: null, done: true, name, email };
}
