import type { Metadata } from "next";
import { departmentNames, grantableRoles, linkTargets, listAccessRequests } from "@/lib/auth/accounts";
import { requireRole } from "@/lib/auth/viewer";
import { AccessPanel } from "../../_components/access-panel";

export const metadata: Metadata = {
  title: "Access · The Buzz Crew",
};

export default async function AccessPage() {
  const v = await requireRole("coo");
  return <AccessPanel requests={listAccessRequests(v)} people={linkTargets(v)} departments={departmentNames()} roles={grantableRoles(v)} viewerEmail={v.email} />;
}
