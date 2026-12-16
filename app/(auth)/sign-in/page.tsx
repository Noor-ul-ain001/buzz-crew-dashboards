import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "../_components/auth-form";
import { AuthScene } from "../_components/auth-scene";

export const metadata: Metadata = {
  title: "Login · The Buzz Crew",
};

export default function SignInPage() {
  return (
    <AuthScene title="Welcome Back" subtitle="Login to continue your journey">
      {/* Reads ?error= / ?notice= from the sign-in callback */}
      <Suspense fallback={<div className="h-[260px]" />}>
        <AuthForm mode="sign-in" />
      </Suspense>
    </AuthScene>
  );
}
