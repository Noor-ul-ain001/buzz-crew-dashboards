import type { Metadata } from "next";
import { Suspense } from "react";
import { configuredProviders } from "@/lib/auth/oauth";
import { homeFor } from "@/lib/auth/token";
import { getViewer } from "@/lib/auth/viewer";
import { AuthForm, type AuthQuery } from "../_components/auth-form";
import { AuthScene } from "../_components/auth-scene";

export const metadata: Metadata = {
  title: "Login · The Buzz Crew",
};

export default function Page({ searchParams }: PageProps<"/sign-in">) {
  return (
    <AuthScene title="Welcome Back" subtitle="Login to continue your journey">
      <Suspense fallback={<div className="h-[260px]" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthScene>
  );
}

/** Reads ?error= / ?notice= (from the OAuth callback) on the server, so the form is in the first HTML. */
async function Form({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : null);
  const query: AuthQuery = { error: one("error"), provider: one("provider"), notice: one("notice"), email: one("email") };
  const v = await getViewer();
  const current = v ? { name: v.name, role: v.role.toUpperCase() === "EMPLOYEE" ? "Crew" : v.role.toUpperCase(), home: homeFor(v.role) } : null;
  return <AuthForm mode="sign-in" providers={configuredProviders()} query={query} current={current} />;
}
