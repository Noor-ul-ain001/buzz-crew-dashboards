import type { Role } from "../auth/token";

/**
 * Role-based data access. Every read in lib/erp and every AI tool names the
 * scopes it touches and calls `assertCan` first, so the policy lives here.
 *
 *  - COO: authorised company-wide access, confidential data included.
 *  - HR: people, attendance, tasks and projects; no finance, sales or payroll.
 *  - Employee: their own tasks and attendance and the project list only.
 */

export type Scope =
  | "people" // employee directory
  | "attendance"
  | "tasks"
  | "projects"
  | "sales" // leads, meetings, agents
  | "finance" // invoices, payments, revenue (confidential)
  | "payroll" // salaries (confidential)
  | "workflows"
  | "governance"; // approvals, audit log, reports

export type Viewer = {
  userId: number;
  employeeId: number;
  role: Role;
  name: string;
  email: string;
};

const policy: Record<Role, Record<Scope, "all" | "own" | "none">> = {
  coo: { people: "all", attendance: "all", tasks: "all", projects: "all", sales: "all", finance: "all", payroll: "all", workflows: "all", governance: "all" },
  hr: { people: "all", attendance: "all", tasks: "all", projects: "all", sales: "none", finance: "none", payroll: "none", workflows: "none", governance: "none" },
  employee: { people: "own", attendance: "own", tasks: "own", projects: "all", sales: "none", finance: "none", payroll: "none", workflows: "none", governance: "none" },
};

export const CONFIDENTIAL: Scope[] = ["finance", "payroll"];

export class AccessDenied extends Error {
  constructor(
    public scope: Scope,
    public role: Role,
  ) {
    super(`The ${role} role cannot read ${scope} data.`);
    this.name = "AccessDenied";
  }
}

export const accessLevel = (v: Viewer, s: Scope) => policy[v.role][s];

/** Throws unless the viewer may read the scope at all. */
export function assertCan(v: Viewer, ...scopes: Scope[]) {
  for (const s of scopes) if (policy[v.role][s] === "none") throw new AccessDenied(s, v.role);
}

/** The employee id rows must be limited to, or null for company-wide access. */
export function ownOnly(v: Viewer, s: Scope): number | null {
  return policy[v.role][s] === "own" ? v.employeeId : null;
}

/** Tables each role's free-form SQL may read (see lib/ai/sql.ts). */
export function readableTables(role: Role): Set<string> {
  const base = ["departments", "employees", "projects", "tasks", "attendance", "clients", "leave_requests", "work_reports"];
  if (role === "coo") {
    return new Set([...base, "payroll", "leads", "meetings", "invoices", "workflows", "workflow_runs", "approvals", "reports"]);
  }
  if (role === "hr") return new Set(base);
  return new Set<string>();
}
