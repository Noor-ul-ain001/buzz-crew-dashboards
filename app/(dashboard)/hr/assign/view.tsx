import { requireRole } from "@/lib/auth/viewer";
import { today } from "@/lib/erp/dates";
import { activeProjects, assignablePeople, listWork } from "@/lib/erp/work";
import { AssignForm } from "../_components/assign-form";
import { toAssignedTask, toStaff } from "../_components/hr-data";

/** Reads `?person=` so the "+" on a person card pre-selects them (streamed under Suspense). */
export default async function AssignView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const v = await requireRole("hr");
  const sp = await searchParams;
  const raw = sp.person;
  const person = (Array.isArray(raw) ? raw[0] : raw)?.trim() || undefined;
  const t = today();

  const people = (await assignablePeople(v)).map(toStaff);
  const tasks = (await listWork(v)).map((x) => toAssignedTask(x, t));
  const open = new Map<number, number>();
  for (const x of tasks) if (x.status !== "done") open.set(x.assignee.id, (open.get(x.assignee.id) ?? 0) + 1);
  // What HR assigned most recently, newest first.
  const recent = tasks
    .filter((x) => x.by?.name === v.name)
    .sort((a, b) => b.id - a.id)
    .slice(0, 6);

  return (
    <AssignForm
      initialPerson={person}
      people={people}
      projects={await activeProjects(v)}
      openCounts={Object.fromEntries(open)}
      recent={recent}
    />
  );
}
