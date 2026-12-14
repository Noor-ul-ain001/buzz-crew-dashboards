import type { Metadata } from "next";
import { AuthForm } from "../_components/auth-form";
import { AuthScene } from "../_components/auth-scene";

export const metadata: Metadata = {
  title: "Login · The Buzz Crew",
};

export default function SignInPage() {
  return (
    <AuthScene title="Welcome Back" subtitle="Login to continue your journey">
      <AuthForm mode="sign-in" />
    </AuthScene>
  );
}
