import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/viewer";
import { clientNames, listClients, listInvoices, listLeads, listProjects, salaryList, salesPeople } from "@/lib/erp/business";
import { today } from "@/lib/erp/dates";
import { assignablePeople } from "@/lib/erp/work";
import { ClientsBoard, InvoicesBoard, LeadsBoard, ProjectsBoard, SalariesBoard } from "../../_components/business-forms";
import { PageMark } from "../../_components/low-poly";

export const metadata: Metadata = {
  title: "Business data · The Buzz Crew",
};

const tabs = [
  { id: "leads", label: "Leads & meetings" },
  { id: "projects", label: "Projects" },
  { id: "clients", label: "Clients" },
  { id: "invoices", label: "Invoices & payments" },
  { id: "salaries", label: "Salaries" },
] as const;
type Tab = (typeof tabs)[number]["id"];

export default function CooBusinessPage({ searchParams }: PageProps<"/coo/business">) {
  return (
    <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-white/50">Loading…</div>}>
      <BusinessView searchParams={searchParams} />
    </Suspense>
  );
}

/** Where the COO enters the records the dashboard, alerts, reports and AI read: nothing here is generated. */
async function BusinessView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const v = await requireRole("coo");
  const sp = await searchParams;
  const tab = (tabs.find((t) => t.id === sp.tab)?.id ?? "leads") as Tab;
  const t = today();

  let body: React.ReactNode;
  if (tab === "leads") body = <LeadsBoard leads={await listLeads(v)} area="coo" people={await salesPeople(v)} today={t} />;
  else if (tab === "projects")
    body = (
      <ProjectsBoard
        projects={await listProjects(v)}
        area="coo"
        owners={(await assignablePeople(v)).map((p) => ({ id: p.id, name: p.name, department: p.department }))}
        clients={await clientNames(v)}
        today={t}
      />
    );
  else if (tab === "clients") body = <ClientsBoard clients={await listClients(v)} />;
  else if (tab === "invoices") body = <InvoicesBoard invoices={await listInvoices(v)} clients={await clientNames(v)} projects={(await listProjects(v)).map((p) => ({ id: p.id, name: p.name }))} today={t} />;
  else body = <SalariesBoard rows={await salaryList(v)} />;

  return (
    <div className="bz-stagger flex flex-col gap-5 fit:h-full fit:min-h-0 fit:overflow-y-auto [&>*]:shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[var(--bz-night-2)] px-4 py-3.5 sm:px-5">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.6rem] font-semibold">
            <PageMark seed={9} />
            Business data
          </h1>
          <p className="text-[0.78rem] font-semibold text-white/45">Real records only. Revenue, payments, sales, alerts, reports and Buzz AI all read from here.</p>
        </div>
        <nav aria-label="Section" className="bz-noscrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-full bg-[var(--bz-night-2)] p-1 text-[0.75rem] font-extrabold">
          {tabs.map((x) => (
            <Link
              key={x.id}
              href={`/coo/business?tab=${x.id}`}
              aria-current={x.id === tab ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 transition-colors ${x.id === tab ? "bg-white text-[var(--bz-ink)]" : "text-white/60 hover:text-white"}`}
            >
              {x.label}
            </Link>
          ))}
        </nav>
      </div>
      {body}
    </div>
  );
}
