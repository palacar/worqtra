import { NextResponse } from "next/server";
import { saveNotificationPrefs } from "@/server/notifications";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  await saveNotificationPrefs(viewer, await request.json().catch(() => null));
  return NextResponse.json({ ok: true });
}
