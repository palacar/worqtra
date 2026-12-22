import Link from "next/link";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { formatWhen } from "@/lib/dates";
import { formatAddress } from "@/lib/format";
import { listRequests } from "@/server/requests";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";

export const metadata = { title: "Requests" };

export default async function RequestsPage() {
  const viewer = await requireViewer();
  const requests = await listRequests(viewer);
  const blocked = await createsBlocked(viewer);
  return (
    <div>
      <PageHeader eyebrow="Work" title="Requests" description="Inbound work before it becomes an estimate." action={blocked ? undefined : { href: "/requests/new", label: "New request" }} />
      {blocked ? <div className="mb-4"><SuspendedCreateNotice /></div> : null}
      <ListSearch targetId="requests-list" placeholder="Search number, title, client, address, or description" />
      <div id="requests-list" className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[640px] text-sm">
          <tbody>
            {requests.map((request) => (
              <tr
                key={request.id}
                className="border-t border-line"
                data-search={`${request.number} ${request.title} ${request.client.name} ${request.property ? formatAddress(request.property) : ""} ${request.description}`}
              >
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
            {requests.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                  No requests yet.
                </td>
              </tr>
            ) : (
              <tr data-search-empty hidden>
                <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                  No matches
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
