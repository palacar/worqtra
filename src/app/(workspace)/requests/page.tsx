import Link from "next/link";
import { ClickableRow } from "@/components/clickable-row";
import { ListPager } from "@/components/list-pager";
import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page-header";
import { SortHeader } from "@/components/sort-header";
import { StatusBadge } from "@/components/status-badge";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";
import { formatAddress } from "@/lib/format";
import { OFFICE_LIST_LABELS } from "@/lib/list-labels";
import { formatRequested, parseListQuery } from "@/lib/list-query";
import { listRequestsPage } from "@/server/list-pages";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Requests" };

const STATUS_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "NEW", label: "New" },
  { value: "ASSESSED", label: "Assessment scheduled" },
  { value: "QUOTED", label: "Quoted" },
  { value: "CONVERTED", label: "Converted" },
  { value: "CLOSED", label: "Archived" },
  { value: "LOST", label: "Lost" },
];

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const query = parseListQuery(await searchParams, { sort: "date", dir: "desc" });
  const [{ total, rows }, blocked] = await Promise.all([listRequestsPage(viewer, query), createsBlocked(viewer)]);
  return (
    <div>
      <PageHeader
        eyebrow="Work"
        title={`All requests (${total} ${total === 1 ? "result" : "results"})`}
        description="Inbound work before it becomes an estimate."
        action={blocked ? undefined : { href: "/requests/new", label: "New request" }}
      />
      {blocked ? <div className="mb-4"><SuspendedCreateNotice /></div> : null}
      <ListToolbar path="/requests" query={query} statusOptions={STATUS_OPTIONS} searchPlaceholder="Search requests..." labels={OFFICE_LIST_LABELS} />
      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-paper md:block">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-[#f8fafc] text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3"><SortHeader path="/requests" query={query} column="client" label="Client" /></th>
              <th className="px-4 py-3"><SortHeader path="/requests" query={query} column="title" label="Title" /></th>
              <th className="px-4 py-3">Property</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3"><SortHeader path="/requests" query={query} column="date" label="Requested" defaultDir="desc" /></th>
              <th className="px-4 py-3"><SortHeader path="/requests" query={query} column="status" label="Status" /></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((request) => {
              const phone = request.contactPhone || request.client.phone;
              const email = request.contactEmail || request.client.email;
              const address = request.property ? formatAddress({ ...request.property, line2: request.property.unit || request.property.line2 }).replaceAll("\n", ", ") : "—";
              return (
                <ClickableRow key={request.id} href={`/requests/${request.id}`}>
                  <td className="px-4 py-3 font-semibold text-ink">{request.client.name}</td>
                  <td className="px-4 py-3">{request.title}</td>
                  <td className="px-4 py-3 text-stone-600">{address}</td>
                  <td className="px-4 py-3">
                    <span className="block">{phone || "—"}</span>
                    <span className="block text-stone-500">{email || "—"}</span>
                  </td>
                  <td className="px-4 py-3">{formatRequested(request.createdAt)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={request.status === "CLOSED" ? "ARCHIVED" : request.status} />
                  </td>
                </ClickableRow>
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-stone-500">No requests match these filters.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((request) => {
          const phone = request.contactPhone || request.client.phone;
          const email = request.contactEmail || request.client.email;
          const address = request.property ? formatAddress({ ...request.property, line2: request.property.unit || request.property.line2 }).replaceAll("\n", ", ") : "";
          return (
            <li key={request.id}>
              <Link href={`/requests/${request.id}`} className="block rounded-2xl border border-line bg-paper p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{request.client.name}</p>
                  <StatusBadge status={request.status === "CLOSED" ? "ARCHIVED" : request.status} />
                </div>
                <p className="mt-1 text-sm">{request.title}</p>
                {address ? <p className="mt-1 text-sm text-stone-600">{address}</p> : null}
                <p className="mt-2 text-sm">{phone || "—"}</p>
                <p className="text-sm text-stone-500">{email || "—"}</p>
                <p className="mt-2 text-xs text-stone-500">{formatRequested(request.createdAt)}</p>
              </Link>
            </li>
          );
        })}
        {rows.length === 0 ? <li className="rounded-2xl border border-line bg-paper px-4 py-8 text-center text-sm text-stone-500">No requests match these filters.</li> : null}
      </ul>
      <ListPager path="/requests" query={query} total={total} label="Page" />
    </div>
  );
}
