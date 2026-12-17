import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/viewer";
import { recentActivity, teamToday } from "@/lib/erp/work";
import { TeamPulsePage } from "../../_components/team-pulse-page";

export const metadata: Metadata = {
  title: "Attendance · The Buzz Crew",
};

export default async function HrAttendancePage() {
  const v = await requireRole("hr");
  return <TeamPulsePage seed={7} title="Attendance & activity" team={await teamToday(v)} activity={await recentActivity(v, 40)} message="/hr/messages" selfId={v.employeeId} />;
}
