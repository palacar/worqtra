import { NextResponse } from "next/server";
import { processDueNotices } from "@/server/appointment-notices";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") || "";
  if (!secret || header !== `Bearer ${secret}`) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const result = await processDueNotices();
  return NextResponse.json({ ok: true, ...result });
}
