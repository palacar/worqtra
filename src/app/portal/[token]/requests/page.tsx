import { notFound } from "next/navigation";
import { PortalRequestForm } from "@/components/portal-request-form";
import { PortalSearch } from "@/components/portal-search";
import { formatWhen } from "@/lib/dates";
import { statusLabel } from "@/lib/labels";
import { portalAddress } from "@/lib/portal-format";
import { getPortalDashboard } from "@/server/portal";

export const metadata = { title: "Requests" };

export default async function PortalRequestsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await getPortalDashboard(token);
  if (!data) notFound();
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl">Your requests</h1>
          <p className="mt-1 text-sm text-[#64748b]">Service requests you have sent to {data.client.company.name}.</p>
        </div>
        <PortalRequestForm
          token={token}
          properties={data.properties.map((property) => ({ id: property.id, label: property.label, line1: property.line1 }))}
          contact={{ name: data.client.name, phone: data.client.phone, email: data.client.email }}
        />
      </div>
        <PortalSearch placeholder="Search address or title" />
      <ul className="space-y-3">
        {data.requests.map((request) => (
          <li
            key={request.id}
            data-portal-card
            data-search={`${request.title} ${request.description} ${portalAddress(request.property)}`}
            className="rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{request.title}</p>
                <p className="mt-1 text-sm text-[#64748b]">{portalAddress(request.property)}</p>
              </div>
              <span className="text-sm text-[#64748b]">{statusLabel(request.status)}</span>
            </div>
            <p className="mt-2 text-xs text-[#64748b]">Opened {formatWhen(request.createdAt)}</p>
          </li>
        ))}
      </ul>
      {data.requests.length === 0 ? <p className="text-sm text-[#64748b]">No requests yet.</p> : null}
      <p data-portal-empty hidden className="text-sm text-[#64748b]">
        No requests match that search.
      </p>
    </div>
  );
}
