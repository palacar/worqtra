import { NextResponse } from "next/server";
import { processDueNotices } from "@/server/appointment-notices";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") || "";
  if (!secret || header !== `Bearer ${secret}`) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const result = await processDueNotices();
  const stubbed = result.emails.filter((item) => item.status === "STUBBED").length;
  console.log(
    `Reminder run: processed ${result.processed}, sent ${result.sent}. SMTP transport ${result.smtpConfigured ? "configured" : "not configured"}. Stubbed emails: ${stubbed}.`,
  );
  return NextResponse.json({ ok: true, ...result });
}
