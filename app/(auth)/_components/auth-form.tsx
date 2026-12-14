"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  AppleIcon,
  EyeIcon,
  FacebookIcon,
  GoogleIcon,
  LockIcon,
  MailIcon,
  UserIcon,
} from "./decor";

type FieldProps = {
  icon: React.ReactNode;
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  password?: boolean;
};

function Field({ icon, label, name, type = "text", autoComplete, password }: FieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const inputType = password ? (visible ? "text" : "password") : type;

  return (
    <div className="bz-field flex h-[46px] items-center rounded-full pr-3.5 sm:h-[52px] sm:pr-4">
      <span className="bz-badge grid h-[46px] w-[46px] shrink-0 sm:h-[52px] sm:w-[52px] place-items-center rounded-full text-white">
        {icon}
      </span>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={inputType}
        required
        autoComplete={autoComplete}
        placeholder={label}
        className="h-full min-w-0 flex-1 bg-transparent pl-3 text-[0.9rem] sm:pl-4 sm:text-[0.95rem] font-semibold text-[var(--bz-violet)] outline-none placeholder:font-semibold placeholder:text-[#8f8399]"
      />
      {password && (
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="ml-2 text-[#8f8399] transition-colors hover:text-[var(--bz-plum)]"
        >
          <EyeIcon open={!visible} />
        </button>
      )}
    </div>
  );
}

function Divider() {
  return (
    <div className="my-4 flex items-center gap-3 text-[0.8rem] sm:my-5 sm:text-sm font-semibold text-[var(--bz-muted)]">
      <span className="h-px flex-1 bg-[#d9cfd9]" />
      or continue with
      <span className="h-px flex-1 bg-[#d9cfd9]" />
    </div>
  );
}

function SocialRow() {
  const items = [
    { label: "Continue with Google", icon: <GoogleIcon /> },
    { label: "Continue with Apple", icon: <AppleIcon /> },
    { label: "Continue with Facebook", icon: <FacebookIcon /> },
  ];
  return (
    <div className="flex items-center justify-center gap-6 sm:gap-9">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          aria-label={item.label}
          className="bz-social grid h-[48px] w-[48px] sm:h-[58px] sm:w-[58px] place-items-center rounded-full"
        >
          {item.icon}
        </button>
      ))}
    </div>
  );
}

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const isSignIn = mode === "sign-in";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // TODO: wire to your auth provider
      }}
      className="flex flex-col"
    >
      <div className="flex flex-col gap-3 sm:gap-4">
        {isSignIn ? (
          <>
            <Field icon={<UserIcon />} label="Email or Username" name="identifier" autoComplete="username" />
            <Field icon={<LockIcon />} label="Password" name="password" password autoComplete="current-password" />
          </>
        ) : (
          <>
            <Field icon={<UserIcon />} label="Full Name" name="name" autoComplete="name" />
            <Field icon={<MailIcon />} label="Email Address" name="email" type="email" autoComplete="email" />
            <Field icon={<LockIcon />} label="Password" name="password" password autoComplete="new-password" />
            <Field icon={<LockIcon />} label="Confirm Password" name="confirmPassword" password autoComplete="new-password" />
          </>
        )}
      </div>

      {isSignIn ? (
        <Link
          href="#"
          className="mt-2.5 self-end text-[0.8rem] sm:mt-3 sm:text-[0.82rem] font-bold text-[var(--bz-plum)] hover:underline"
        >
          Forgot Password?
        </Link>
      ) : (
        <label className="mt-2.5 flex items-center gap-2 text-[0.8rem] sm:mt-3 sm:text-[0.82rem] font-semibold text-[var(--bz-muted)]">
          <input type="checkbox" required className="h-4 w-4 accent-[var(--bz-plum)]" />
          I agree to the{" "}
          <Link href="#" className="font-bold text-[var(--bz-plum)] hover:underline">
            Terms &amp; Privacy
          </Link>
        </label>
      )}

      <button
        type="submit"
        className="bz-button bz-display mt-4 h-[50px] rounded-full text-[1.2rem] sm:mt-5 sm:h-[56px] sm:text-[1.35rem] font-semibold tracking-wide text-white"
      >
        {isSignIn ? "Login" : "Sign Up"}
      </button>

      <Divider />
      <SocialRow />

      <p className="mt-4 text-center text-[0.9rem] sm:mt-6 sm:text-[0.98rem] font-semibold text-[var(--bz-muted)]">
        {isSignIn ? "Don’t have an account?" : "Already have an account?"}{" "}
        <Link
          href={isSignIn ? "/sign-up" : "/sign-in"}
          className="font-extrabold text-[var(--bz-plum)] hover:underline"
        >
          {isSignIn ? "Sign Up" : "Login"}
        </Link>
      </p>
    </form>
  );
}
