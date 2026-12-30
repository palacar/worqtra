import { NextResponse } from "next/server";
import { listNotifications, markNotificationsRead, unreadNotificationCount } from "@/server/notifications";
import { requireViewer } from "@/server/viewer";

export async function GET() {
  const viewer = await requireViewer();
  const [items, unread] = await Promise.all([listNotifications(viewer), unreadNotificationCount(viewer.userId)]);
  return NextResponse.json({
    unread,
    items: items.map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body,
      href: item.href,
      readAt: item.readAt,
      createdAt: item.createdAt,
    })),
  });
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  const body = (await request.json().catch(() => null)) as { id?: string } | null;
  await markNotificationsRead(viewer, body?.id);
  return NextResponse.json({ ok: true });
}
