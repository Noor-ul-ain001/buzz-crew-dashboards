import { fredoka, nunito } from "../fonts";
import "./auth.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${nunito.variable} ${fredoka.variable} bz-auth flex h-dvh flex-1 overflow-hidden`}>
      {children}
    </div>
  );
}
