import type { DatabaseSync } from "node:sqlite";
import { addDays, iso, todayDate } from "./dates";

/**
 * Seeds the real team: 12 people in 9 departments, their accounts and
 * departments. Nothing else is invented: attendance, tasks, leave, leads,
 * clients, projects, invoices and salaries all come from people using the
 * app. The one exception is Nazish's 10 starting leads ("Prospect 1-10"),
 * to be renamed from the Leads page.
 */

const departments = ["Executive", "Client Acquisition", "Lead Generation", "Content", "Design", "Development", "Video", "Social Media", "People"] as const;
type Dept = (typeof departments)[number];

type Seed = {
  key: string;
  name: string;
  title: string;
  dept: Dept;
  manager?: string;
  agent?: boolean;
  hired: number; // days ago
  avatar: { skin: string; hair: string; hairColor: string; shirt: string };
};

// ids are 1-based in this order
const staff: Seed[] = [
  { key: "coo", name: "Noor Khan", title: "Chief Operating Officer", dept: "Executive", hired: 1500, avatar: { skin: "#f1c9a8", hair: "long", hairColor: "#3b2a22", shirt: "#6b3f98" } },
  { key: "sunainah", name: "Sunainah", title: "HR Manager", dept: "People", manager: "coo", hired: 900, avatar: { skin: "#f6d3b8", hair: "long", hairColor: "#3b2a22", shirt: "#3f97ab" } },
  { key: "samreen", name: "Samreen", title: "Client Acquisition Executive", dept: "Client Acquisition", manager: "coo", agent: true, hired: 800, avatar: { skin: "#e9b48f", hair: "long", hairColor: "#2a1f1c", shirt: "#e5bd2e" } },
  { key: "noorulain", name: "Noor ul Ain", title: "Client Acquisition Executive", dept: "Client Acquisition", manager: "coo", agent: true, hired: 420, avatar: { skin: "#f1c9a8", hair: "bun", hairColor: "#3b2a22", shirt: "#8c62b3" } },
  { key: "mohit", name: "Mohit", title: "Client Acquisition Executive", dept: "Client Acquisition", manager: "coo", agent: true, hired: 380, avatar: { skin: "#c98f69", hair: "short", hairColor: "#1f1a24", shirt: "#254079" } },
  { key: "saffa", name: "Saffa", title: "Client Acquisition Executive", dept: "Client Acquisition", manager: "coo", agent: true, hired: 250, avatar: { skin: "#f6d3b8", hair: "bun", hairColor: "#7a4a2c", shirt: "#eea25c" } },
  { key: "umama", name: "Umama", title: "Content Writer", dept: "Content", manager: "coo", hired: 450, avatar: { skin: "#f1c9a8", hair: "long", hairColor: "#2a1f1c", shirt: "#4b2f86" } },
  { key: "aneeqa", name: "Aneeqa", title: "Graphic Designer", dept: "Design", manager: "coo", hired: 600, avatar: { skin: "#e9b48f", hair: "long", hairColor: "#2a1f1c", shirt: "#e5bd2e" } },
  { key: "noor", name: "Noor", title: "Developer", dept: "Development", manager: "coo", hired: 700, avatar: { skin: "#e9b48f", hair: "short", hairColor: "#2a1f1c", shirt: "#3f97ab" } },
  { key: "mohemin", name: "Mohemin", title: "Video Editor", dept: "Video", manager: "coo", hired: 500, avatar: { skin: "#c98f69", hair: "curly", hairColor: "#2a1f1c", shirt: "#254079" } },
  { key: "nazish", name: "Nazish", title: "Lead Generation Executive", dept: "Lead Generation", manager: "coo", agent: true, hired: 400, avatar: { skin: "#f6d3b8", hair: "long", hairColor: "#9a5b3a", shirt: "#8c62b3" } },
  { key: "yashab", name: "Yashab", title: "Social Media Manager", dept: "Social Media", manager: "coo", hired: 550, avatar: { skin: "#f1c9a8", hair: "short", hairColor: "#5a2f2a", shirt: "#6b3f98" } },
];

const ID = Object.fromEntries(staff.map((s, i) => [s.key, i + 1])) as Record<string, number>;

/** Placeholder email for each seeded account; the part before "@" is also how CREW_LOGINS finds the employee. */
export const emailFor = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@buzzcrew.example`;

export function seed(db: DatabaseSync) {
  const t0 = todayDate();
  const day = (n: number) => iso(addDays(t0, n));

  db.exec("BEGIN");
  try {
    const insDept = db.prepare("INSERT INTO departments (id, name) VALUES (?, ?)");
    departments.forEach((d, i) => insDept.run(i + 1, d));
    const deptId = (d: Dept) => departments.indexOf(d) + 1;

    const insEmp = db.prepare(
      "INSERT INTO employees (id, name, email, job_title, department_id, manager_id, hire_date, status, is_sales_agent, avatar) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)",
    );
    staff.forEach((s, i) => {
      insEmp.run(i + 1, s.name, emailFor(s.name), s.title, deptId(s.dept), s.manager ? ID[s.manager] : null, day(-s.hired), s.agent ? 1 : 0, JSON.stringify(s.avatar));
    });
    const heads: Record<Dept, string> = {
      Executive: "coo",
      "Client Acquisition": "samreen",
      "Lead Generation": "nazish",
      Content: "umama",
      Design: "aneeqa",
      Development: "noor",
      Video: "mohemin",
      "Social Media": "yashab",
      People: "sunainah",
    };
    const setHead = db.prepare("UPDATE departments SET head_id = ? WHERE id = ?");
    for (const d of departments) setHead.run(ID[heads[d]], deptId(d));

    // One account per person, with a placeholder email and no password. Nobody can sign in with these:
    // sign-in is Google / GitHub / Facebook only, and an account is linked to a real, verified email
    // on first sign-in (COO_EMAIL / HR_EMAIL) or when HR or the COO approves an access request.
    const insUser = db.prepare("INSERT INTO users (email, password_hash, role, employee_id) VALUES (?, '', ?, ?)");
    for (const s of staff) insUser.run(emailFor(s.name), s.key === "coo" ? "coo" : s.key === "sunainah" ? "hr" : "employee", ID[s.key]);

    // Nazish starts with 10 leads; rename the companies from the Leads page.
    const insClient = db.prepare("INSERT INTO clients (name, industry) VALUES (?, 'Not set')");
    const insLead = db.prepare("INSERT INTO leads (client_id, agent_id, stage, value, created_at, updated_at) VALUES (?, ?, 'new', 0, ?, ?)");
    for (let i = 1; i <= 10; i++) insLead.run(Number(insClient.run(`Prospect ${i}`).lastInsertRowid), ID.nazish, iso(t0), iso(t0));

    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded_on', ?)").run(iso(t0));
    db.prepare(
      "INSERT INTO audit_log (at, actor_type, actor_name, action, data_scopes, outcome) VALUES (?, 'system', 'ERP', 'Database created with the team roster', 'all', 'executed')",
    ).run(new Date().toISOString());
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
