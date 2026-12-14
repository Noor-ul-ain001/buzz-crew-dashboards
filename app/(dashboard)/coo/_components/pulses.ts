import type { Person } from "../../_components/avatar";
import { Icon, type IconName } from "../../_components/icon";
import { people } from "../../_components/people";

export type Pulse = {
  dept: string;
  lead: Person;
  icon: IconName;
  tone: string; // card gradient
  ink: string; // accent colour for the visual
  metric: string;
  label: string;
  visual: "bars" | "ring" | "dots" | "avatars";
  chip: string;
  value: string;
};

export const pulses: Pulse[] = [
  {
    dept: "Sales",
    lead: people.zara,
    icon: "briefcase",
    tone: "linear-gradient(160deg,#efe5fa 0%,#d6c2ee 100%)",
    ink: "#6b3f98",
    metric: "18",
    label: "meetings booked this week",
    visual: "bars",
    chip: "6 agents",
    value: "▲ 12%",
  },
  {
    dept: "Engineering",
    lead: people.omar,
    icon: "tasks",
    tone: "linear-gradient(160deg,#f6f0e6 0%,#e4d8c6 100%)",
    ink: "#4b2f86",
    metric: "3",
    label: "projects behind schedule",
    visual: "ring",
    chip: "14 overdue",
    value: "72%",
  },
  {
    dept: "Operations",
    lead: people.bilal,
    icon: "fingerprint",
    tone: "linear-gradient(160deg,#dff1f2 0%,#b3dde1 100%)",
    ink: "#25788c",
    metric: "92%",
    label: "attendance today",
    visual: "dots",
    chip: "4 late",
    value: "48 / 52",
  },
  {
    dept: "Finance",
    lead: people.peter,
    icon: "wallet",
    tone: "linear-gradient(160deg,#fbf3d6 0%,#efdc98 100%)",
    ink: "#8a6a0c",
    metric: "610K",
    label: "client payments pending",
    visual: "avatars",
    chip: "5 invoices",
    value: "PKR",
  },
];
