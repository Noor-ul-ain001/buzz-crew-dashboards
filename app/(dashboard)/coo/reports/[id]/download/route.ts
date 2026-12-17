import { getViewer } from "@/lib/auth/viewer";
import { audit } from "@/lib/erp/audit";
import { getReport, reportMarkdown } from "@/lib/erp/reports";

/** Download a stored report as Markdown. */
export async function GET(_req: Request, ctx: RouteContext<"/coo/reports/[id]/download">) {
  const v = await getViewer();
  if (!v || v.role !== "coo") return new Response("Forbidden", { status: 403 });
  const { id } = await ctx.params;
  const r = await getReport(v, Number(id));
  if (!r) return new Response("Not found", { status: 404 });
  await audit({ actor: "user", viewer: v, action: `Downloaded ${r.title} (${r.period_end})`, scopes: ["governance"], outcome: "read", detail: { report_id: r.id } });
  return new Response(reportMarkdown(r), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${r.kind}-report-${r.period_end}.md"`,
    },
  });
}
