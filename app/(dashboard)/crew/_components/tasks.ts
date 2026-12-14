import { people } from "../../_components/people";
import type { Person } from "../../_components/avatar";

export type Task = {
  day: string;
  month: string;
  title: string;
  meta: string;
  by: Person;
  next: string;
  time: string;
  tint: string;
  progress: number; // 0-100
};

/* Placeholder tasks for the signed-in employee. */
export const tasks: Task[] = [
  { day: "16", month: "Dec", title: "Q4 Sales Deck", meta: "From Michael K.", by: people.michael, next: "Review client slides", time: "45 min", tint: "#cdeef0", progress: 45 },
  { day: "17", month: "Dec", title: "Brand Refresh", meta: "From Alice K.", by: people.alice, next: "Moodboard round 2", time: "1 h 20 min", tint: "#fbefc2", progress: 35 },
  { day: "18", month: "Dec", title: "Payroll Export", meta: "From Peter D.", by: people.peter, next: "Share timesheets", time: "25 min", tint: "#cdeef0", progress: 60 },
  { day: "Today", month: "High priority", title: "Client Portal UI", meta: "From Omar F.", by: people.omar, next: "Fix login flow", time: "45 min", tint: "#fbefc2", progress: 50 },
  { day: "19", month: "Dec", title: "Onboarding Docs", meta: "From Julia B.", by: people.julia, next: "Write the FAQ", time: "56 min", tint: "#ecdcf5", progress: 30 },
  { day: "20", month: "Dec", title: "Sprint Review", meta: "From Michael K.", by: people.michael, next: "Prepare demo", time: "30 min", tint: "#ecdcf5", progress: 20 },
  { day: "21", month: "Dec", title: "Vendor Invoices", meta: "From Peter D.", by: people.peter, next: "Attach receipts", time: "15 min", tint: "#cdeef0", progress: 10 },
  { day: "22", month: "Dec", title: "Team Retro", meta: "From Julia B.", by: people.julia, next: "Add your notes", time: "10 min", tint: "#fbefc2", progress: 0 },
];
