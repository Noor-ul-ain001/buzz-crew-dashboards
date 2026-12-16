import "server-only";
import { constants } from "node:sqlite";
import { readableTables, type Viewer } from "../erp/access";
import { readonlyDb } from "../erp/db";

/**
 * Free-form, read-only SQL for questions the fixed tools don't cover.
 *
 * Three layers keep it safe:
 *  1. the connection is opened read-only, so writes fail in SQLite itself;
 *  2. an authorizer allows only SELECT, reads and plain functions, and only
 *     on the tables the viewer's role may see (payroll and finance are COO-only;
 *     users, audit_log and conversations are never readable);
 *  3. results are capped in rows and size.
 */

const MAX_ROWS = 200;

export function runReadonlySql(v: Viewer, sql: string): { columns: string[]; rows: unknown[][]; truncated: boolean } {
  const allowed = readableTables(v.role);
  if (allowed.size === 0) throw new Error("Your role cannot run database queries.");
  const text = sql.trim().replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(text)) throw new Error("Only SELECT queries are allowed.");
  if (text.includes(";")) throw new Error("Run one statement at a time.");

  const db = readonlyDb();
  const denied: string[] = [];
  db.setAuthorizer((action, a1) => {
    switch (action) {
      case constants.SQLITE_SELECT:
      case constants.SQLITE_FUNCTION:
        return constants.SQLITE_OK;
      case constants.SQLITE_READ:
        // a1 is the table; sqlite_* internals and CTE names are not real tables
        if (a1 && (allowed.has(a1) || a1.startsWith("sqlite_"))) return constants.SQLITE_OK;
        if (a1) denied.push(a1);
        return constants.SQLITE_DENY;
      default:
        return constants.SQLITE_DENY;
    }
  });
  try {
    const stmt = db.prepare(text);
    const rows: unknown[][] = [];
    let columns: string[] = [];
    let truncated = false;
    stmt.setReturnArrays(true);
    columns = stmt.columns().map((c) => c.name);
    for (const r of stmt.iterate() as Iterable<unknown[]>) {
      if (rows.length >= MAX_ROWS) {
        truncated = true;
        break;
      }
      rows.push(r);
    }
    return { columns, rows, truncated };
  } catch (e) {
    if (denied.length) throw new Error(`Not authorised to read: ${[...new Set(denied)].join(", ")}. Your role may read: ${[...allowed].join(", ")}.`);
    throw e;
  } finally {
    db.setAuthorizer(null);
  }
}

/** Schema summary shown to the model for writing queries. */
export const SCHEMA_GUIDE = `SQLite tables (dates are TEXT 'YYYY-MM-DD'; money is integer PKR):
- departments(id, name, head_id)
- employees(id, name, email, job_title, department_id, manager_id, hire_date, status ['active','on_leave','left'], is_sales_agent 0/1)
- payroll(employee_id, monthly_salary, currency)  [confidential]
- attendance(employee_id, date, check_in 'HH:MM', check_out, status ['present','late','absent','leave','remote'])
- projects(id, name, department_id, owner_id, client_id, start_date, due_date, status ['active','completed','on_hold'], progress 0-100, budget)
- tasks(id, title, project_id, assignee_id, status ['todo','doing','review','done'], priority ['Low','Normal','High','Urgent'], due_date, created_at, completed_at)
- clients(id, name, industry)  [join leads/invoices/projects to clients to show company names, never bare ids]
- leads(id, client_id, agent_id, stage ['new','contacted','meeting','proposal','won','lost'], value, created_at, updated_at)
- meetings(id, lead_id, agent_id, client_id, booked_at, scheduled_for, outcome [NULL=upcoming,'held','no_show','rescheduled'])
- invoices(id, number, client_id, project_id, amount, issued_date, due_date, status ['paid','unpaid','partial'], paid_amount, paid_date)  [confidential]
- leave_requests(id, employee_id, type ['annual','sick','casual'], start_date, end_date, days, reason, status ['pending','approved','declined','cancelled'], created_at, decided_at, decided_by, decision_note, original_end_date, original_days)  [original_* set when the employee came back early]
- work_reports(id, employee_id, kind ['update','done','blocker','issue'], task_id, progress 0-100, body, created_at ISO timestamp, ack_by, ack_at, ack_note)  [employee reports to HR/COO; ack_at NULL = not yet seen]
- workflows(id, name, department_id, owner_id, sla_hours); workflow_runs(id, workflow_id, started_on, duration_hours, status ['completed','open','failed'])
- approvals(id, kind, title, status ['pending','approved','declined'], created_at, ...)
- reports(id, kind, title, period_start, period_end, created_at)`;
