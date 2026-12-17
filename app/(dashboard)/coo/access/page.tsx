import type { Metadata } from "next";
import { departmentNames, grantableRoles, linkTargets, listAccessRequests } from "@/lib/auth/accounts";
import { requireRole } from "@/lib/auth/viewer";
import { AccessPanel } from "../../_components/access-panel";

export const metadata: Metadata = {
  title: "Access · The Buzz Crew",
};

export default async function AccessPage() {
  const v = await requireRole("coo");
  return <AccessPanel requests={await listAccessRequests(v)} people={await linkTargets(v)} departments={await departmentNames()} roles={grantableRoles(v)} viewerEmail={v.email} />;
}
