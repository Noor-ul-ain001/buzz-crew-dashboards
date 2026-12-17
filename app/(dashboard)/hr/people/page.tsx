import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/viewer";
import { today } from "@/lib/erp/dates";
import { assignablePeople, listWork, teamToday } from "@/lib/erp/work";
import { PeopleBoard } from "../_components/people-board";
import { toAssignedTask, toStaff } from "../_components/hr-data";

export const metadata: Metadata = {
  title: "People · The Buzz Crew",
};

export default async function HrPeoplePage() {
  const v = await requireRole("hr");
  const t = today();
  const attendance = Object.fromEntries((await teamToday(v)).map((d) => [d.person.id, d.status]));
  return <PeopleBoard people={(await assignablePeople(v)).map(toStaff)} tasks={(await listWork(v)).map((x) => toAssignedTask(x, t))} attendance={attendance} />;
}
