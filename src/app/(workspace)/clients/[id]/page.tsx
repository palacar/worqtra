import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { ClientForm, PropertyForm } from "@/components/editors";
import { StatusBadge } from "@/components/status-badge";
import { formatAddress, money } from "@/lib/format";
import { getClient } from "@/server/clients";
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
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        <div>
          <h1 className="font-serif text-4xl">{client.name}</h1>
          <p className="text-sm text-stone-600">{[client.email, client.phone].filter(Boolean).join(" · ")}</p>
          <p className="text-sm text-stone-600">{client.allowCardPayments ? "Card payments allowed" : "Card payments off for new invoices"}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {blocked ? null : (
            <>
              <Link className="rounded-lg bg-copper px-3 py-2 text-white" href={`/estimates/new?client=${client.id}`}>
                New estimate
              </Link>
              <Link className="rounded-lg border border-line bg-paper px-3 py-2" href={`/requests/new?client=${client.id}`}>
                New request
              </Link>
            </>
          )}
          <a className="rounded-lg border border-line bg-paper px-3 py-2" href={portalLink}>
            Open client portal
          </a>
          <CopyLink url={portalLink} label="Copy client portal link" />
        </div>
        <section className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-2xl">Properties</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {client.properties.map((property) => (
              <li key={property.id}>
                <span className="font-medium">{property.label}</span>
                <p className="text-stone-600">{formatAddress(property).replaceAll("\n", ", ")}</p>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <PropertyForm clientId={client.id} />
          </div>
        </section>
        <RecordList title="Estimates" rows={client.estimates.map((estimate) => ({ href: `/estimates/${estimate.id}`, label: `${estimate.number} · ${estimate.title}`, status: estimate.status, amount: money(estimate.totalCents) }))} />
        <RecordList title="Jobs" rows={client.jobs.map((job) => ({ href: `/jobs/${job.id}`, label: `${job.number} · ${job.title}`, status: job.status }))} />
        <RecordList title="Invoices" rows={client.invoices.map((invoice) => ({ href: `/invoices/${invoice.id}`, label: invoice.number, status: invoice.status, amount: money(invoice.balanceCents) }))} />
        <RecordList title="Requests" rows={client.requests.map((request) => ({ href: `/requests/${request.id}`, label: `${request.number} · ${request.title}`, status: request.status }))} />
      </div>
      <aside className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="mb-3 font-serif text-2xl">Contact</h2>
        <ClientForm client={client} />
      </aside>
    </div>
  );
}

function RecordList({ rows, title }: { title: string; rows: { href: string; label: string; status: string; amount?: string }[] }) {
  return (
    <section className="rounded-2xl border border-line bg-paper p-4">
      <h2 className="font-serif text-2xl">{title}</h2>
      <ul className="mt-2 space-y-2 text-sm">
        {rows.map((row) => (
          <li key={row.href} className="flex items-center justify-between gap-3">
            <Link href={row.href} className="hover:text-copper">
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
