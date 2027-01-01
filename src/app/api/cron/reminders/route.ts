import { NextResponse } from "next/server";
import { processDueNotices } from "@/server/appointment-notices";
import { processClientFollowUps } from "@/server/client-followups";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") || "";
  if (!secret || header !== `Bearer ${secret}`) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const result = await processDueNotices();
  const followUps = await processClientFollowUps();
  const emails = [...result.emails, ...followUps.emails];
  const stubbed = emails.filter((item) => item.status === "STUBBED").length;
  console.log(
    `Reminder run: processed ${result.processed}, sent ${result.sent}. Follow-up emails: ${followUps.emails.length}. SMTP transport ${result.smtpConfigured ? "configured" : "not configured"}. Stubbed emails: ${stubbed}.`,
  );
  return NextResponse.json({ ok: true, ...result, emails, followUps: followUps.emails.length });
}
