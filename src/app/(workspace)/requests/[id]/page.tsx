import Link from "next/link";
import { notFound } from "next/navigation";
import { RequestForm } from "@/components/editors";
import { FieldPanel } from "@/components/field-panel";
import { RequestMoreMenu } from "@/components/record-menus";
import { StatusBadge } from "@/components/status-badge";
import { TranslatedText } from "@/components/translated-text";
import { dateKeyFromUtcNoon, formatWhen } from "@/lib/dates";
import { langOf, localeOf, messages } from "@/lib/i18n";
import { translatedOrNull } from "@/lib/translate";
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
  const lang = office ? "en" : langOf(viewer);
  const copy = messages(lang);
  const locale = localeOf(lang);
  const descriptionEs = office ? null : await translatedOrNull(request.description, lang);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
          <p className="text-xs uppercase tracking-[0.16em] text-copper">Request</p>
          <h1 className="font-serif text-4xl">{request.title}</h1>
          <p className="mt-2 text-sm text-stone-600">
            {request.client.name} · {office ? "opened" : copy.opened} {formatWhen(request.createdAt, false, locale)}
          </p>
          {request.lastFieldOutcome ? (
            <div className="mt-2">
              <StatusBadge status={request.lastFieldOutcome} lang={lang} />
            </div>
          ) : null}
          {request.contactName || request.preferredDate || request.preferredTimeWindow ? (
            <p className="mt-2 text-sm text-stone-600">
              {[request.contactName, request.contactPhone, request.contactEmail, request.preferredTimeWindow ? request.preferredTimeWindow.toLowerCase() : ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
          {request.description ? (
            office ? (
              <p className="mt-4 whitespace-pre-wrap text-sm">{request.description}</p>
            ) : (
              <TranslatedText
                original={request.description}
                translated={descriptionEs}
                viewOriginal={copy.viewOriginal}
                viewTranslation={copy.viewTranslation}
                className="mt-4 whitespace-pre-wrap text-sm"
              />
            )
          ) : null}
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
            clients={clients.map((client) => ({
              id: client.id,
              name: client.name,
              companyName: client.companyName,
              email: client.email,
              phone: client.phone,
              properties: client.properties.map((property) => ({
                id: property.id,
                label: property.label,
                line1: property.line1,
                city: property.city,
                state: property.state,
                postalCode: property.postalCode,
              })),
            }))}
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
