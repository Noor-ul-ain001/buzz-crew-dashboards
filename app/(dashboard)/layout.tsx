import { jakarta, outfit } from "../fonts";
import "./dashboard.css";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${jakarta.variable} ${outfit.variable} bz-dash flex min-h-dvh flex-1`}>{children}</div>;
}
