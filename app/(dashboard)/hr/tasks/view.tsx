import { requireRole } from "@/lib/auth/viewer";
import { today } from "@/lib/erp/dates";
import { assignablePeople, listWork } from "@/lib/erp/work";
import { TaskStatusBoard, type Props } from "../_components/task-status";
import { toAssignedTask, toStaff } from "../_components/hr-data";

/** Awaits `?q=` / `?person=` / `?status=` (streamed under Suspense — searchParams can't be awaited during prerender). */
export default async function TasksView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const v = await requireRole("hr");
  const sp = await searchParams;
  const one = (key: string) => {
    const x = sp[key];
    return (Array.isArray(x) ? x[0] : x)?.trim() || undefined;
  };
  const t = today();

  const props: Props = {
    tasks: (await listWork(v)).map((x) => toAssignedTask(x, t)),
    people: (await assignablePeople(v)).map(toStaff),
    initialQuery: one("q"),
    initialPerson: one("person"),
    initialStatus: (one("status") as Props["initialStatus"]) ?? "all",
  };

  return <TaskStatusBoard {...props} />;
}
