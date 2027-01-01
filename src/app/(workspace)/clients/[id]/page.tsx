import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { ClientDetail, ClientSidebar } from "@/components/client-detail";
import { ClientForm } from "@/components/client-form";
import { PropertyForm } from "@/components/editors";
import { StatusBadge } from "@/components/status-badge";
import { companyCommDefaults } from "@/lib/client-identity";
import { money } from "@/lib/format";
import { paymentTermsLabel, resolvedPaymentTerms } from "@/lib/payment-terms";
import { clientCommunications, getClient } from "@/server/clients";
import { appBaseUrl } from "@/server/url";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Client" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const client = await getClient(viewer, (await params).id);
  if (!client) notFound();
  const portalLink = `${await appBaseUrl()}/portal/${client.portalToken}`;
  const blocked = await createsBlocked(viewer);
  const communications = (await clientCommunications(client.companyId, client.id)).map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
  const lifetimeValueCents = client.invoices.filter((invoice) => invoice.status !== "VOID").reduce((sum, invoice) => sum + invoice.amountPaidCents, 0);
  const outstandingCents = client.invoices.filter((invoice) => invoice.status !== "VOID").reduce((sum, invoice) => sum + invoice.balanceCents, 0);
  const paymentTerms = resolvedPaymentTerms(client.paymentTerms, client.company.defaultPaymentTerms);
  const detail = {
    id: client.id,
    name: client.name,
    email: client.email,
    archived: client.archived,
    leadSource: client.leadSource,
    paymentTermsLabel: client.paymentTerms ? paymentTermsLabel(client.paymentTerms) : `Company default (${paymentTermsLabel(paymentTerms)})`,
    notes: client.notes,
    tags: client.tags,
    billingLine1: client.billingLine1,
    billingLine2: client.billingLine2,
    billingCity: client.billingCity,
    billingState: client.billingState,
    billingPostalCode: client.billingPostalCode,
    contacts: client.contacts,
    properties: client.properties,
    lifetimeValueCents,
    outstandingCents,
    lastCommunication: communications[0] ?? null,
  };
  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">
        <ClientDetail
          client={detail}
          communications={communications}
          files={client.files.map((file) => ({
            id: file.id,
            originalName: file.originalName,
            storageKey: file.storageKey,
            createdAt: file.createdAt.toISOString(),
          }))}
          companyId={client.companyId}
          blocked={blocked}
        />
        <RecordList title="Estimates" rows={client.estimates.map((estimate) => ({ href: `/estimates/${estimate.id}`, label: `${estimate.number} · ${estimate.title}`, status: estimate.status, amount: money(estimate.totalCents) }))} />
        <RecordList title="Jobs" rows={client.jobs.map((job) => ({ href: `/jobs/${job.id}`, label: `${job.number} · ${job.title}`, status: job.status }))} />
        <RecordList title="Invoices" rows={client.invoices.map((invoice) => ({ href: `/invoices/${invoice.id}`, label: invoice.number, status: invoice.status, amount: money(invoice.balanceCents) }))} />
        <RecordList title="Requests" rows={client.requests.map((request) => ({ href: `/requests/${request.id}`, label: request.title, status: request.status }))} />
        <div id="add-property" className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="mb-3 font-serif text-2xl">Add property</h2>
          <PropertyForm clientId={client.id} />
        </div>
        <div id="edit-client" className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="mb-3 font-serif text-2xl">Edit client</h2>
          <ClientForm client={client} defaults={companyCommDefaults(client.company)} />
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <a className="rounded-lg border border-line bg-paper px-3 py-2" href={portalLink}>
            Open client portal
          </a>
          <CopyLink url={portalLink} label="Copy client portal link" />
        </div>
      </div>
      <ClientSidebar client={detail} />
    </div>
  );
}

function RecordList({ rows, title }: { title: string; rows: { href: string; label: string; status: string; amount?: string }[] }) {
  return (
    <section className="rounded-2xl border border-line bg-paper p-4">
      <h2 className="font-serif text-2xl">{title}</h2>
      <ul className="mt-2 space-y-2 text-sm">
        {rows.map((row) => (
          <li key={row.href} className="flex min-w-0 items-center justify-between gap-3">
            <Link href={row.href} className="min-w-0 break-words hover:text-copper">
              {row.label}
            </Link>
            <span className="flex items-center gap-2">
              {row.amount ? <span>{row.amount}</span> : null}
              <StatusBadge status={row.status} />
            </span>
          </li>
        ))}
        {rows.length === 0 ? <li className="text-stone-500">None yet.</li> : null}
      </ul>
    </section>
  );
}
