import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { formatWhen } from "@/lib/dates";
import { listNotifications, markNotificationsRead } from "@/server/notifications";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const viewer = await requireViewer();
  const items = await listNotifications(viewer);
  await markNotificationsRead(viewer);
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Inbox" title="Notifications" description="Quote activity, assignments, and appointment reminders." />
      {items.length === 0 ? <p className="text-sm text-stone-500">No notifications yet.</p> : null}
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id} className="rounded-2xl border border-line bg-paper p-4">
            <p className="font-medium">{item.title}</p>
            <p className="mt-1 text-sm text-stone-600">{item.body}</p>
            <p className="mt-1 text-xs text-stone-500">{formatWhen(item.createdAt, true)}</p>
            {item.href ? (
              <Link href={item.href} className="mt-2 inline-block text-sm text-copper">
                Open
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
