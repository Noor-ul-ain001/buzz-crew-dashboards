import type { Metadata } from "next";
import { AuthForm } from "../_components/auth-form";
import { AuthScene } from "../_components/auth-scene";

export const metadata: Metadata = {
  title: "Sign Up · The Buzz Crew",
};

export default function SignUpPage() {
  return (
    <AuthScene title="Join the Crew" subtitle="Sign up to start your journey">
      <AuthForm mode="sign-up" />
    </AuthScene>
  );
}
