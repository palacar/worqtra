import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { savePushSubscription } from "@/server/notifications";
import { requireViewer } from "@/server/viewer";

export async function GET() {
  return NextResponse.json({ publicKey: process.env.VAPID_PUBLIC_KEY || "" });
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  try {
    await savePushSubscription(viewer, (await request.json().catch(() => ({}))) as { endpoint?: string; p256dh?: string; auth?: string });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const known = actionFailure(error, "Notifications could not be enabled.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
