"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "../erp/audit";
import { passwordLogin } from "./password";
import { SESSION_COOKIE, SESSION_TTL_S, homeFor, signSession } from "./token";

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/sign-in");
}

export type PasswordSignInState = { error: string | null; email: string };

/** Email + password sign-in (COO and HR only; see lib/auth/password.ts). */
export async function passwordSignIn(_prev: PasswordSignInState, form: FormData): Promise<PasswordSignInState> {
  const email = String(form.get("email") ?? "").slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email.trim() || !password) return { error: "Enter your email and password.", email };

  const result = passwordLogin(email, password);
  if (result.kind === "locked") return { error: `Too many wrong attempts. Try again in ${result.minutes} min.`, email };
  if (result.kind === "invalid") return { error: "That email and password don't match.", email };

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
