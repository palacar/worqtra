import Link from "next/link";
import { notFound } from "next/navigation";
import { RequestForm } from "@/components/editors";
import { FieldPanel } from "@/components/field-panel";
import { RequestMoreMenu } from "@/components/record-menus";
import { dateKeyFromUtcNoon, formatWhen } from "@/lib/dates";
import { clientOptions } from "@/server/clients";
import { fieldPanelProps } from "@/server/field-view";
import { getRequest } from "@/server/requests";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { accessRole } from "@/lib/guards";

export const metadata = { title: "Request" };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const request = await getRequest(viewer, (await params).id);
  if (!request) notFound();
  const field = await fieldPanelProps(viewer, { requestId: request.id });
  const office = accessRole(viewer) !== "TECHNICIAN";
  const blocked = await createsBlocked(viewer);
  const clients = office ? await clientOptions(viewer) : [];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
          <p className="text-xs uppercase tracking-[0.16em] text-copper">{request.number}</p>
          <h1 className="font-serif text-4xl">{request.title}</h1>
          <p className="mt-2 text-sm text-stone-600">
            {request.client.name} · opened {formatWhen(request.createdAt)}
          </p>
          {request.description ? <p className="mt-4 whitespace-pre-wrap text-sm">{request.description}</p> : null}
          </div>
          {office ? <RequestMoreMenu requestId={request.id} createsBlocked={blocked} /> : null}
        </div>
        {office ? (
          <div>
            {request.status === "CONVERTED" ? <p className="text-sm text-stone-600">This request was converted and is still on file.</p> : null}
            <ul className="mt-4 space-y-1 text-sm">
              {request.estimates.map((estimate) => (
                <li key={estimate.id}>
                  <Link className="text-copper" href={`/estimates/${estimate.id}`}>
                    {estimate.number} · {estimate.status}
                  </Link>
                </li>
              ))}
              {request.jobs.map((job) => (
                <li key={job.id}>
                  <Link className="text-copper" href={`/jobs/${job.id}`}>
                    {job.number} · {job.status}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <FieldPanel requestId={request.id} {...field} />
      </div>
      {office ? (
        <div className="rounded-2xl border border-line bg-paper p-5">
          <RequestForm
            clients={clients.map((client) => ({ id: client.id, name: client.name, properties: client.properties }))}
            initial={{
              id: request.id,
              clientId: request.clientId,
              propertyId: request.propertyId,
              title: request.title,
              description: request.description,
              preferredDate: request.preferredDate ? dateKeyFromUtcNoon(request.preferredDate) : "",
              status: request.status,
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
