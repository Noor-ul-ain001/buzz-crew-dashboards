import type { Person } from "../../_components/avatar";
import { people } from "../../_components/people";

/* Placeholder ERP data for the static COO design. */

export type AlertStatus = "approval" | "overdue" | "attendance" | "payment" | "workflow";

export type AlertRow = {
  event: string;
  kind: "AI recommendation" | "Smart alert";
  from: Person | string;
  fromLabel?: string;
  to?: Person;
  dept: string;
  status: AlertStatus;
  date: string;
};

export const alerts: AlertRow[] = [
  { event: "Rebalance 6 tasks", kind: "AI recommendation", from: people.ali, to: people.hina, dept: "Engineering", status: "approval", date: "14/12" },
  { event: "Website revamp, 5 days late", kind: "Smart alert", from: people.omar, dept: "Engineering", status: "overdue", date: "13/12" },
  { event: "Late check-ins ×4 this week", kind: "Smart alert", from: people.bilal, dept: "Operations", status: "attendance", date: "12/12" },
  { event: "INV-2041 unpaid for 30 days", kind: "Smart alert", from: "NL", fromLabel: "Nimbus Ltd", dept: "Finance", status: "payment", date: "10/12" },
  { event: "Move lead follow-ups to Zara", kind: "AI recommendation", from: people.dave, to: people.zara, dept: "Sales", status: "approval", date: "09/12" },
  { event: "Lead follow-up workflow slowing", kind: "Smart alert", from: people.zara, dept: "Sales", status: "workflow", date: "08/12" },
  { event: "INV-2033 unpaid for 18 days", kind: "Smart alert", from: "AC", fromLabel: "Acme Co", dept: "Finance", status: "payment", date: "07/12" },
  { event: "QA backlog over 40 tickets", kind: "Smart alert", from: people.george, dept: "Engineering", status: "overdue", date: "06/12" },
];

export const delayedProjects = [
  { name: "Website revamp", owner: people.omar, progress: 58, late: "5 days late" },
  { name: "Mobile app v2", owner: people.hina, progress: 71, late: "3 days late" },
  { name: "CRM migration", owner: people.ali, progress: 40, late: "2 days late" },
];

export const pendingByEmployee = [
  { person: people.ali, pending: 9, overdue: 4 },
  { person: people.omar, pending: 7, overdue: 3 },
  { person: people.hina, pending: 4, overdue: 0 },
];

export const meetingsThisWeek = [
  { person: people.zara, count: 7 },
  { person: people.dave, count: 6 },
  { person: people.alice, count: 5 },
];

export const auditLog = [
  { time: "08:31", actor: "Buzz AI", action: "Answered “Which projects are delayed?”", data: "Projects, Tasks", outcome: "Read only" },
  { time: "08:30", actor: "Buzz AI", action: "Generated daily management report", data: "All departments", outcome: "Read only" },
  { time: "08:12", actor: "Buzz AI", action: "Proposed rebalancing 6 tasks (Ali → Hina)", data: "Tasks, Workload", outcome: "Awaiting approval" },
  { time: "Yesterday", actor: "Sara Malik", action: "Approved lead reassignment to Zara", data: "Sales pipeline", outcome: "Approved" },
  { time: "Yesterday", actor: "Buzz AI", action: "Flagged 4 late check-ins for Bilal", data: "Attendance", outcome: "Read only" },
  { time: "Yesterday", actor: "Sara Malik", action: "Declined a salary adjustment suggestion", data: "Payroll", outcome: "Declined" },
  { time: "12 Dec", actor: "Buzz AI", action: "Answered “What is our monthly revenue?”", data: "Sales, Invoices", outcome: "Read only" },
] as const;
