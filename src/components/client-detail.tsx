"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { archiveClientAction } from "@/server/actions";
import { phoneTypeLabel } from "@/lib/client-identity";
import { formatAddress, mapsHref, money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/status-badge";

type Contact = {
  id: string;
  firstName: string;
  lastName: string;
  roleTitle: string;
  isPrimary: boolean;
  emails: { id: string; email: string }[];
  phones: { id: string; phone: string; type: string }[];
};

type Property = {
  id: string;
  label: string;
  line1: string;
  line2: string;
  unit: string;
  city: string;
  state: string;
  postalCode: string;
  accessNotes: string;
};

type CommRow = {
  id: string;
  toEmail: string;
  subject: string;
  snippet: string;
  status: string;
  createdAt: string;
};

type FileRow = {
  id: string;
  originalName: string;
  storageKey: string;
  createdAt: string;
};

export function ClientDetail({
  client,
  communications,
  files,
  companyId,
  blocked,
  portalHref,
}: {
  client: {
    id: string;
    name: string;
    email: string;
    archived: boolean;
    leadSource: string;
    paymentTermsLabel: string;
    notes: string;
    tags: string[];
    billingLine1: string;
    billingLine2: string;
    billingCity: string;
    billingState: string;
    billingPostalCode: string;
    contacts: Contact[];
    properties: Property[];
    lifetimeValueCents: number;
    outstandingCents: number;
    lastCommunication: CommRow | null;
  };
  communications: CommRow[];
  files: FileRow[];
  companyId: string;
  blocked: boolean;
  portalHref: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"info" | "communication" | "files">("info");
  const [showAllContacts, setShowAllContacts] = useState(false);
  const [propertyQuery, setPropertyQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);

  const contactRows = useMemo(() => {
    const rows: { key: string; label: string; value: string; href?: string; primary: boolean }[] = [];
    for (const contact of client.contacts) {
      const name = [contact.firstName, contact.lastName].filter(Boolean).join(" ") || client.name;
      for (const email of contact.emails) {
        rows.push({
          key: email.id,
          label: `${name}${contact.roleTitle ? ` · ${contact.roleTitle}` : ""} · Email`,
          value: email.email,
          href: `mailto:${email.email}`,
          primary: contact.isPrimary,
        });
      }
      for (const phone of contact.phones) {
        rows.push({
          key: phone.id,
          label: `${name} · ${phoneTypeLabel(phone.type)}`,
          value: phone.phone,
          href: `tel:${phone.phone}`,
          primary: contact.isPrimary,
        });
      }
    }
    return rows;
  }, [client.contacts, client.name]);

  const visibleContacts = showAllContacts ? contactRows : contactRows.slice(0, 4);
  const hiddenCount = Math.max(0, contactRows.length - 4);
  const properties = client.properties.filter((property) => {
    const haystack = [property.label, property.line1, property.unit, property.city, property.state, property.postalCode].join(" ").toLowerCase();
    return haystack.includes(propertyQuery.trim().toLowerCase());
  });
  const billing = formatAddress({
    line1: client.billingLine1,
    line2: client.billingLine2,
    city: client.billingCity,
    state: client.billingState,
    postalCode: client.billingPostalCode,
  });

  async function uploadFile(file: File) {
    setUploading(true);
    setFileError(null);
    const body = new FormData();
    body.set("file", file);
    const response = await fetch(`/api/clients/${client.id}/files`, { method: "POST", body });
    const payload = (await response.json()) as { ok?: boolean; error?: string };
    setUploading(false);
    if (!response.ok || !payload.ok) {
      setFileError(payload.error || "The file could not be uploaded.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <StatusBadge status={client.archived ? "ARCHIVED" : "ACTIVE"} />
          <h1 className="mt-2 break-words font-serif text-4xl">{client.name}</h1>
        </div>
        <div className="flex max-w-full flex-wrap gap-2">
          {client.email ? (
            <a className="rounded-lg border border-line bg-paper px-3 py-2 text-sm" href={`mailto:${client.email}`}>
              Email
            </a>
          ) : null}
          <a
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-paper px-3 text-sm"
            href={portalHref}
            target="_blank"
            rel="noreferrer"
          >
            <Eye className="h-4 w-4" />
            View as client
          </a>
          {blocked ? null : (
            <div className="relative">
              <Button type="button" onClick={() => setCreateOpen((open) => !open)}>
                + Create
              </Button>
              {createOpen ? (
                <div className="absolute right-0 z-10 mt-1 w-40 rounded-xl border border-line bg-paper p-2 text-sm shadow-sm">
                  <Link className="block rounded-lg px-2 py-1 hover:bg-sand" href={`/estimates/new?client=${client.id}`}>
                    Quote
                  </Link>
                  <Link className="block rounded-lg px-2 py-1 hover:bg-sand" href={`/jobs/new?client=${client.id}`}>
                    Job
                  </Link>
                  <Link className="block rounded-lg px-2 py-1 hover:bg-sand" href={`/invoices/new?client=${client.id}`}>
                    Invoice
                  </Link>
                  <Link className="block rounded-lg px-2 py-1 hover:bg-sand" href={`/requests/new?client=${client.id}`}>
                    Request
                  </Link>
                </div>
              ) : null}
            </div>
          )}
          <div className="relative">
            <Button type="button" variant="outline" onClick={() => setMoreOpen((open) => !open)}>
              ···
            </Button>
            {moreOpen ? (
              <div className="absolute right-0 z-10 mt-1 w-56 rounded-xl border border-line bg-paper p-2 text-sm shadow-sm">
                <a
                  className="block rounded-lg px-2 py-1 hover:bg-sand"
                  href={portalHref}
                  target="_blank"
                  rel="noreferrer"
                >
                  View as client
                </a>
                <button
                  type="button"
                  className="block w-full rounded-lg px-2 py-1 text-left hover:bg-sand"
                  onClick={() => {
                    void navigator.clipboard.writeText(portalHref).then(() => {
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    });
                  }}
                >
                  {copied ? "Copied" : "Copy client portal link"}
                </button>
                <button
                  type="button"
                  className="block w-full rounded-lg px-2 py-1 text-left hover:bg-sand"
                  onClick={() => {
                    void archiveClientAction(client.id, !client.archived).then(() => router.refresh());
                  }}
                >
                  {client.archived ? "Restore client" : "Archive client"}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">Contact info</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {visibleContacts.map((row) => (
            <li key={row.key} className="min-w-0 text-sm">
              <p className="break-words text-xs uppercase tracking-wide text-stone-500">
                {row.label} {row.primary ? <span className="text-copper">★</span> : null}
              </p>
              {row.href ? (
                <a className="break-all text-copper" href={row.href}>
                  {row.value}
                </a>
              ) : (
                <p className="break-all">{row.value}</p>
              )}
            </li>
          ))}
        </ul>
        {hiddenCount > 0 && !showAllContacts ? (
          <button type="button" className="mt-3 text-sm text-copper" onClick={() => setShowAllContacts(true)}>
            {hiddenCount} more
          </button>
        ) : null}
        <div className="mt-3 flex gap-3 text-sm">
          <a className="text-copper" href="#edit-client">
            + Add email
          </a>
          <a className="text-copper" href="#edit-client">
            + Add phone
          </a>
        </div>
      </section>

      <div className="flex flex-wrap gap-2 text-sm">
        {(
          [
            ["info", "Client information"],
            ["communication", "Communication"],
            ["files", "Files and media"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`rounded-lg px-3 py-2 ${tab === id ? "bg-copper text-white" : "border border-line bg-paper"}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "communication" ? (
        <section className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-2xl">Communication</h2>
          <ul className="mt-3 space-y-3 text-sm">
            {communications.map((row) => (
              <li key={row.id} className="border-b border-line/70 pb-2">
                <p className="font-medium">{row.subject}</p>
                <p className="text-stone-600">
                  {row.toEmail} · {new Date(row.createdAt).toLocaleString()}
                </p>
                <p className="text-stone-500">{row.snippet}</p>
              </li>
            ))}
            {communications.length === 0 ? <li className="text-stone-500">No emails sent yet.</li> : null}
          </ul>
        </section>
      ) : null}

      {tab === "files" ? (
        <section className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-2xl">Files and media</h2>
          <label className="mt-3 block text-sm">
            Upload a photo or PDF
            <Input
              className="mt-1"
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadFile(file);
              }}
            />
          </label>
          {fileError ? <p className="mt-2 text-sm text-red-700">{fileError}</p> : null}
          <ul className="mt-3 space-y-2 text-sm">
            {files.map((file) => {
              const name = file.storageKey.split("/")[1] ?? file.storageKey;
              return (
                <li key={file.id}>
                  <a className="text-copper" href={`/api/files/${companyId}/${name}`}>
                    {file.originalName}
                  </a>
                  <span className="ml-2 text-stone-500">{new Date(file.createdAt).toLocaleDateString()}</span>
                </li>
              );
            })}
            {files.length === 0 ? <li className="text-stone-500">No files yet.</li> : null}
          </ul>
        </section>
      ) : null}

      <section className="rounded-2xl border border-line bg-paper p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl">Properties</h2>
          <a className="text-sm text-copper" href="#add-property">
            +
          </a>
        </div>
        <div className="mt-3 rounded-xl border border-line p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">Billing address</p>
            <a className="text-copper" href="#edit-client">
              Edit
            </a>
          </div>
          <p className="mt-1 whitespace-pre-line text-stone-600">{billing || "Same as the first property when one is added."}</p>
        </div>
        <Input className="mt-3" placeholder="Search properties" value={propertyQuery} onChange={(event) => setPropertyQuery(event.target.value)} />
        <div className="mt-3 max-w-full overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="py-2">Address</th>
                <th className="py-2">City</th>
                <th className="py-2">State</th>
                <th className="py-2">ZIP</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {properties.map((property) => {
                const address = formatAddress({ ...property, line2: property.unit || property.line2 });
                return (
                  <tr key={property.id} className="border-t border-line">
                    <td className="py-2">
                      <span className="font-medium">{property.label}</span>
                      <p className="text-stone-600">{property.line1}{property.unit ? `, ${property.unit}` : ""}</p>
                      {property.accessNotes ? <p className="text-stone-500">{property.accessNotes}</p> : null}
                    </td>
                    <td className="py-2">{property.city}</td>
                    <td className="py-2">{property.state}</td>
                    <td className="py-2">{property.postalCode}</td>
                    <td className="py-2 text-right">
                      <a className="text-copper" href={mapsHref(address)} target="_blank" rel="noreferrer">
                        Map
                      </a>
                    </td>
                  </tr>
                );
              })}
              {properties.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-stone-500">
                    No properties match.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function ClientSidebar({
  client,
}: {
  client: {
    leadSource: string;
    paymentTermsLabel: string;
    notes: string;
    tags: string[];
    lifetimeValueCents: number;
    outstandingCents: number;
    lastCommunication: CommRow | null;
  };
}) {
  return (
    <aside className="min-w-0 space-y-4">
      <section className="rounded-2xl border border-line bg-paper p-4 text-sm">
        <p className="text-xs uppercase tracking-wide text-stone-500">Payment terms</p>
        <p className="mt-1 font-medium">{client.paymentTermsLabel}</p>
        <p className="mt-3 text-xs uppercase tracking-wide text-stone-500">Lead source</p>
        <p className="mt-1">{client.leadSource || "Not set"}</p>
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4 text-sm">
        <p className="text-xs uppercase tracking-wide text-stone-500">Lifetime value</p>
        <p className="mt-1 font-serif text-3xl">{money(client.lifetimeValueCents)}</p>
        <p className="mt-3 text-xs uppercase tracking-wide text-stone-500">Current balance</p>
        <p className="mt-1 font-serif text-2xl">{money(client.outstandingCents)}</p>
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4 text-sm">
        <p className="text-xs uppercase tracking-wide text-stone-500">Tags</p>
        <p className="mt-1">{client.tags.length ? client.tags.join(", ") : "None"}</p>
        <p className="mt-3 text-xs uppercase tracking-wide text-stone-500">Last communication</p>
        {client.lastCommunication ? (
          <p className="mt-1">
            {client.lastCommunication.subject}
            <span className="block text-stone-500">
              {client.lastCommunication.toEmail} · {new Date(client.lastCommunication.createdAt).toLocaleString()}
            </span>
            <span className="block text-stone-500">{client.lastCommunication.snippet}</span>
          </p>
        ) : (
          <p className="mt-1 text-stone-500">None yet.</p>
        )}
        <p className="mt-3 text-xs uppercase tracking-wide text-stone-500">Internal notes</p>
        <p className="mt-1 whitespace-pre-wrap">{client.notes || "No notes."}</p>
      </section>
    </aside>
  );
}
