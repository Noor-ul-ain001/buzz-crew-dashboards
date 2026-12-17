import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { runScheduled, systemViewer } from "@/lib/erp/automation";

export const maxDuration = 300;

/**
 * Scheduled reports and recommendations. vercel.json runs it daily at 04:00 UTC
 * (09:00 in the office); Vercel Cron sends `Authorization: Bearer $CRON_SECRET`
 * itself. Another scheduler (GitHub Actions, crontab) can call it the same way.
 */
export async function GET(req: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "Set CRON_SECRET to enable scheduled runs." }, { status: 503 });
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const v = await systemViewer();
  if (!v) return Response.json({ error: "No COO account to run as." }, { status: 500 });
  const out = await runScheduled(v);
  return Response.json({ ok: true, ...out });
}
