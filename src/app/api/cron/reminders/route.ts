import { NextResponse } from "next/server";
import { processDueNotices } from "@/server/appointment-notices";
import { processClientFollowUps } from "@/server/client-followups";
import { runDatabaseBackup } from "@/server/backups";
import { sendErrorDigest } from "@/server/error-monitor";
import { runUptimeChecks } from "@/server/uptime";
import { hookServerErrors } from "@/server/error-hook";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") || "";
  if (!secret || header !== `Bearer ${secret}`) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  hookServerErrors();
  const result = await processDueNotices();
  const followUps = await processClientFollowUps();
  const emails = [...result.emails, ...followUps.emails];
  const stubbed = emails.filter((item) => item.status === "STUBBED").length;
  console.log(
    `Reminder run: processed ${result.processed}, sent ${result.sent}. Follow-up emails: ${followUps.emails.length}. SMTP transport ${result.smtpConfigured ? "configured" : "not configured"}. Stubbed emails: ${stubbed}.`,
  );
  const uptime = await runUptimeChecks().catch(() => []);
  const digest = await sendErrorDigest().catch(() => 0);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  let backup: { ok: boolean; filename?: string } | null = null;
  if (hour >= 2) {
    backup = await runDatabaseBackup().then((row) => ({ ok: row.ok, filename: row.filename })).catch(() => ({ ok: false }));
  }
  return NextResponse.json({ ok: true, ...result, emails, followUps: followUps.emails.length, uptime, digest, backup });
}
