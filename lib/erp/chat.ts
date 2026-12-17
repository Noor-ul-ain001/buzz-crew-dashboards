import "server-only";
import type { Viewer } from "./access";
import { audit } from "./audit";
import { db, tx } from "./db";
import type { PersonRef } from "./work";

/*
 * Team chat. Two kinds of thread:
 *  - groups: "Everyone" plus one per department, kept in sync with the
 *    employee list (so new hires join automatically);
 *  - direct messages between two people, created on first use.
 */

export type ChatThread = {
  id: number;
  kind: "group" | "dm";
  name: string;
  /** the other person, for DMs */
  person: ChatPerson | null;
  members: number;
  last: { body: string; at: string; mine: boolean; sender: string } | null;
  unread: number;
};

/** COO and HR are tagged in chats so everyone can tell leadership apart. */
export type ChatRole = "coo" | "hr" | null;
export type ChatPerson = PersonRef & { role: ChatRole };

/** A short quote of the message a reply answers. */
export type ChatQuote = { id: number; body: string; sender: string; mine: boolean };

export type ChatMessage = { id: number; body: string; at: string; mine: boolean; sender: ChatPerson; reply: ChatQuote | null };

const now = () => new Date().toISOString();
const PERSON = "e.id AS eid, e.name, e.job_title, d.name AS department, e.avatar";
const person = (r: Record<string, unknown>): PersonRef => ({
  id: r.eid as number,
  name: r.name as string,
  job_title: r.job_title as string,
  department: r.department as string,
  avatar: r.avatar as string,
});

/** The highest role each employee signs in with (COO over HR over employee). */
async function rolesById(): Promise<Map<number, ChatRole>> {
  const rows = await db().prepare("SELECT employee_id, role FROM users").all() as { employee_id: number; role: string }[];
  const rank = { coo: 2, hr: 1 } as Record<string, number>;
  const out = new Map<number, ChatRole>();
  for (const r of rows) {
    const cur = out.get(r.employee_id);
    if ((rank[r.role] ?? 0) > (cur ? rank[cur] : 0)) out.set(r.employee_id, r.role as ChatRole);
  }
  return out;
}

/** Creates the group threads and keeps their members in step with the active employees. */
let synced = "";
async function syncGroups() {
  const d = db();
  // Skip the work when nobody joined, left or changed department since last time.
  const sig = JSON.stringify(await d.prepare("SELECT COUNT(*) AS n, SUM(id * 31 + department_id) AS s, (SELECT COUNT(*) FROM chat_threads) AS t FROM employees WHERE status != 'left'").get());
  if (sig === synced) return;
  const groups: { name: string; ids: number[] }[] = [];
  const active = await d.prepare("SELECT id, department_id FROM employees WHERE status != 'left'").all() as { id: number; department_id: number }[];
  groups.push({ name: "Everyone", ids: active.map((e) => e.id) });
  for (const dep of await d.prepare("SELECT id, name FROM departments ORDER BY name").all() as { id: number; name: string }[]) {
    const ids = active.filter((e) => e.department_id === dep.id).map((e) => e.id);
    if (ids.length >= 2) groups.push({ name: dep.name, ids });
  }
  await tx(async () => {
    for (const g of groups) {
      let t = await d.prepare("SELECT id FROM chat_threads WHERE kind = 'group' AND name = ?").get(g.name) as { id: number } | undefined;
      if (!t) t = { id: Number((await d.prepare("INSERT INTO chat_threads (kind, name, created_at) VALUES ('group', ?, ?)").run(g.name, now())).lastInsertRowid) };
      // New members start with the history marked read.
      const top = (await d.prepare("SELECT COALESCE(MAX(id), 0) AS m FROM chat_messages WHERE thread_id = ?").get(t.id) as { m: number }).m;
      const add = d.prepare("INSERT INTO chat_members (thread_id, employee_id, last_read_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING");
      for (const id of g.ids) await add.run(t.id, id, top);
      await d.prepare(`DELETE FROM chat_members WHERE thread_id = ? AND employee_id NOT IN (${g.ids.map(() => "?").join(",") || "NULL"})`).run(t.id, ...g.ids);
    }
  });
  synced = JSON.stringify(await d.prepare("SELECT COUNT(*) AS n, SUM(id * 31 + department_id) AS s, (SELECT COUNT(*) FROM chat_threads) AS t FROM employees WHERE status != 'left'").get());
}

const isMember = async (v: Viewer, threadId: number) => Boolean(await db().prepare("SELECT 1 FROM chat_members WHERE thread_id = ? AND employee_id = ?").get(threadId, v.employeeId));

export async function listThreads(v: Viewer): Promise<ChatThread[]> {
  await syncGroups();
  const rows = await db()
    .prepare(
      `SELECT t.id, t.kind, t.name, m.last_read_id,
         (SELECT COUNT(*) FROM chat_members x WHERE x.thread_id = t.id) AS members,
         (SELECT COUNT(*) FROM chat_messages c WHERE c.thread_id = t.id AND c.id > m.last_read_id AND c.sender_id != ?) AS unread,
         lm.body AS last_body, lm.at AS last_at, lm.sender_id AS last_sender, ls.name AS last_sender_name
       FROM chat_members m
       JOIN chat_threads t ON t.id = m.thread_id
       LEFT JOIN chat_messages lm ON lm.id = (SELECT MAX(id) FROM chat_messages WHERE thread_id = t.id)
       LEFT JOIN employees ls ON ls.id = lm.sender_id
       WHERE m.employee_id = ?
       ORDER BY COALESCE(lm.at, t.created_at) DESC`,
    )
    .all(v.employeeId, v.employeeId) as Record<string, unknown>[];

  const other = db().prepare(
    `SELECT ${PERSON} FROM chat_members m JOIN employees e ON e.id = m.employee_id JOIN departments d ON d.id = e.department_id WHERE m.thread_id = ? AND m.employee_id != ? LIMIT 1`,
  );
  const roles = await rolesById();
  const threads = await Promise.all(
    rows.map(async (r): Promise<ChatThread> => {
      const dm = r.kind === "dm";
      const p = dm ? (await other.get(r.id as number, v.employeeId) as Record<string, unknown> | undefined) : undefined;
      return {
        id: r.id as number,
        kind: dm ? "dm" : "group",
        name: dm ? ((p?.name as string) ?? "Former employee") : (r.name as string),
        person: p ? { ...person(p), role: roles.get(p.eid as number) ?? null } : null,
        members: Number(r.members),
        unread: Number(r.unread),
        last: r.last_at ? { body: r.last_body as string, at: r.last_at as string, mine: r.last_sender === v.employeeId, sender: r.last_sender_name as string } : null,
      };
    }),
  );
  return threads
    // Groups without messages sort after active chats, "Everyone" first among them.
    .sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? "") || (a.name === "Everyone" ? -1 : b.name === "Everyone" ? 1 : a.name.localeCompare(b.name)));
}

export async function threadMessages(v: Viewer, threadId: number, limit = 200): Promise<ChatMessage[]> {
  if (!await isMember(v, threadId)) return [];
  const rows = await db()
    .prepare(
      `SELECT * FROM (
         SELECT c.id, c.body, c.at, c.sender_id, ${PERSON},
           q.id AS q_id, q.body AS q_body, q.sender_id AS q_sender, qe.name AS q_name
         FROM chat_messages c JOIN employees e ON e.id = c.sender_id JOIN departments d ON d.id = e.department_id
         LEFT JOIN chat_messages q ON q.id = c.reply_to AND q.thread_id = c.thread_id
         LEFT JOIN employees qe ON qe.id = q.sender_id
         WHERE c.thread_id = ? ORDER BY c.id DESC LIMIT ?
       ) ORDER BY id`,
    )
    .all(threadId, limit) as Record<string, unknown>[];
  const roles = await rolesById();
  return rows.map((r) => ({
    id: r.id as number,
    body: r.body as string,
    at: r.at as string,
    mine: r.sender_id === v.employeeId,
    sender: { ...person(r), role: roles.get(r.eid as number) ?? null },
    reply: r.q_id
      ? { id: r.q_id as number, body: (r.q_body as string).slice(0, 160), sender: (r.q_name as string) ?? "Former employee", mine: r.q_sender === v.employeeId }
      : null,
  }));
}

export async function markRead(v: Viewer, threadId: number) {
  await db()
    .prepare("UPDATE chat_members SET last_read_id = (SELECT COALESCE(MAX(id), 0) FROM chat_messages WHERE thread_id = ?) WHERE thread_id = ? AND employee_id = ?")
    .run(threadId, threadId, v.employeeId);
}

export async function sendMessage(v: Viewer, threadId: number, text: string, replyTo: number | null = null): Promise<void> {
  const body = text.trim().slice(0, 2000);
  if (!body) throw new Error("Write a message first.");
  if (!await isMember(v, threadId)) throw new Error("You're not in that chat.");
  // A reply may only quote a message from the same chat.
  const quoted = replyTo ? (await db().prepare("SELECT id FROM chat_messages WHERE id = ? AND thread_id = ?").get(replyTo, threadId) as { id: number } | undefined) : undefined;
  await db()
    .prepare("INSERT INTO chat_messages (thread_id, sender_id, body, at, reply_to) VALUES (?, ?, ?, ?, ?)")
    .run(threadId, v.employeeId, body, now(), quoted?.id ?? null);
  await markRead(v, threadId);
}

/** The DM thread with another employee, created if needed. */
export async function openDm(v: Viewer, otherId: number): Promise<number> {
  if (otherId === v.employeeId) throw new Error("Pick someone else.");
  const ok = await db().prepare("SELECT 1 FROM employees WHERE id = ? AND status != 'left'").get(otherId);
  if (!ok) throw new Error("That person isn't on the team.");
  const key = [v.employeeId, otherId].sort((a, b) => a - b).join(":");
  const found = await db().prepare("SELECT id FROM chat_threads WHERE dm_key = ?").get(key) as { id: number } | undefined;
  if (found) return found.id;
  return tx(async () => {
    const id = Number((await db().prepare("INSERT INTO chat_threads (kind, dm_key, created_by, created_at) VALUES ('dm', ?, ?, ?)").run(key, v.employeeId, now())).lastInsertRowid);
    const add = db().prepare("INSERT INTO chat_members (thread_id, employee_id) VALUES (?, ?)");
    await add.run(id, v.employeeId);
    await add.run(id, otherId);
    await audit({ actor: "user", viewer: v, action: `Started a chat with employee #${otherId}`, scopes: [], outcome: "executed" });
    return id;
  });
}

/** Everyone the viewer can start a chat with: leadership (COO, then HR) first, then the team by name. */
export async function chatPeople(v: Viewer): Promise<ChatPerson[]> {
  const roles = await rolesById();
  const order = (p: ChatPerson) => (p.role === "coo" ? 0 : p.role === "hr" ? 1 : 2);
  return (
    await db()
      .prepare(`SELECT ${PERSON} FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.status != 'left' AND e.id != ? ORDER BY e.name`)
      .all(v.employeeId) as Record<string, unknown>[]
  )
    .map((r): ChatPerson => ({ ...person(r), role: roles.get(r.eid as number) ?? null }))
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
}

/** Unread messages across all the viewer's chats (for nav badges). */
export async function unreadTotal(v: Viewer): Promise<number> {
  await syncGroups();
  return (
    await db()
      .prepare(
        "SELECT COUNT(*) AS n FROM chat_members m JOIN chat_messages c ON c.thread_id = m.thread_id AND c.id > m.last_read_id AND c.sender_id != m.employee_id WHERE m.employee_id = ?",
      )
      .get(v.employeeId) as { n: number }
  ).n;
}
