import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { departmentNames, pendingRequest } from "@/lib/auth/accounts";
import { configuredProviders } from "@/lib/auth/oauth";
import { REQUEST_COOKIE, homeFor, verifyRequest } from "@/lib/auth/token";
import { getViewer } from "@/lib/auth/viewer";
import { AuthForm, type AuthQuery } from "../_components/auth-form";
import { AuthScene } from "../_components/auth-scene";

export const metadata: Metadata = {
  title: "Sign Up · The Buzz Crew",
};

export default function Page({ searchParams }: PageProps<"/sign-up">) {
  return (
    <AuthScene title="Join the Crew" subtitle="Request access to the crew">
      <Suspense fallback={<div className="h-[260px]" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthScene>
  );
}

/** Reads ?error= / ?notice= (from the OAuth callback) on the server, so the form is in the first HTML. */
async function Form({ searchParams }: { searchParams: PageProps<"/sign-up">["searchParams"] }) {
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : null);
  const query: AuthQuery = { error: one("error"), provider: one("provider"), notice: one("notice"), email: one("email") };
  const v = await getViewer();
  const current = v ? { name: v.name, role: v.role.toUpperCase() === "EMPLOYEE" ? "Crew" : v.role.toUpperCase(), home: homeFor(v.role) } : null;
  // After a Google sign-up: the request this browser made, so the person can say who they are.
  const mine = await pendingRequest(verifyRequest((await cookies()).get(REQUEST_COOKIE)?.value));
  const request = mine && (!query.email || query.email === mine.email) ? { name: mine.name ?? "", job_title: mine.job_title ?? "", department: mine.department ?? "", about: mine.about ?? "", email: mine.email } : null;
  return <AuthForm mode="sign-up" providers={configuredProviders()} query={query} current={current} departments={await departmentNames()} request={request} />;
}
