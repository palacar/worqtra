import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { formatWhen } from "@/lib/dates";
import { listRequests } from "@/server/requests";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Requests" };

export default async function RequestsPage() {
  const viewer = await requireViewer();
  const requests = await listRequests(viewer);
  return (
    <div>
      <PageHeader eyebrow="Work" title="Requests" description="Inbound work before it becomes an estimate." action={{ href: "/requests/new", label: "New request" }} />
      <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[640px] text-sm">
          <tbody>
            {requests.map((request) => (
              <tr key={request.id} className="border-t border-line">
                <td className="px-4 py-3">
                  <Link className="font-medium text-copper" href={`/requests/${request.id}`}>
                    {request.number}
                  </Link>
                  <p>{request.title}</p>
                </td>
                <td className="px-4 py-3">{request.client.name}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={request.status} />
                </td>
                <td className="px-4 py-3">{formatWhen(request.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
