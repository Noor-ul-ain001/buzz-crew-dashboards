import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "../_components/auth-form";
import { AuthScene } from "../_components/auth-scene";

export const metadata: Metadata = {
  title: "Sign Up · The Buzz Crew",
};

export default function SignUpPage() {
  return (
    <AuthScene title="Join the Crew" subtitle="Request access with a verified email">
      {/* Reads ?error= / ?notice= from the sign-in callback */}
      <Suspense fallback={<div className="h-[260px]" />}>
        <AuthForm mode="sign-up" />
      </Suspense>
    </AuthScene>
  );
}
