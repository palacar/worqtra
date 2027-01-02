"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { archiveClientAction } from "@/server/actions";
import { money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/status-badge";
import { ClientContacts } from "@/components/client-contacts";
import { DeleteClientDialog } from "@/components/delete-client-dialog";
import { ClientForm } from "@/components/client-form";
import { ClientPropertiesCard, type ClientPropertyView } from "@/components/client-properties-card";
import { ClientWorkOverview } from "@/components/client-work-overview";
import { ClientBillingCard } from "@/components/client-billing-card";
import type { CommDefaults } from "@/lib/client-identity";
import type { BillingRow, WorkItem } from "@/lib/client-work";

type Contact = {
  id: string;
  firstName: string;
  lastName: string;
  roleTitle: string;
  isPrimary: boolean;
  emails: { id: string; email: string; label?: string }[];
  phones: { id: string; phone: string; type: string }[];
};

type CommRow = {
  id: string;
  toEmail: string;
  toName?: string;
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

type FormClient = {
  id: string;
  firstName: string;
  lastName: string;
  companyName: string;
  useCompanyNameAsPrimary: boolean;
  email: string;
  phone: string;
  phoneType: string;
  notes: string;
  leadSource: string;
  paymentTerms: string | null;
  tags: string[];
  allowCardPayments: boolean;
  billingSameAsProperty: boolean;
  billingLine1: string;
  billingLine2: string;
  billingCity: string;
  billingState: string;
  billingPostalCode: string;
  quoteFollowUpEnabled: boolean | null;
  invoiceFollowUpEnabled: boolean | null;
  visitReminderEnabled: boolean | null;
  jobClosureFollowUpEnabled: boolean | null;
  quoteFollowUpDays: number[];
  invoiceFollowUpDays: number[];
  contacts: {
    id?: string;
    firstName: string;
    lastName: string;
    roleTitle: string;
    isPrimary: boolean;
    emails: { email: string; label?: string }[];
    phones: { phone: string; type: string }[];
  }[];
  customFields: { key: string; value: string }[];
};

export function ClientDetail({
  client,
  formClient,
  commDefaults,
  work,
  billing,
  communications,
  files,
  companyId,
  blocked,
  portalHref,
  canDelete = false,
  canManage = true,
  showMoney = true,
  spanish = false,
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
    allowCardPayments: boolean;
    contacts: Contact[];
    properties: ClientPropertyView[];
    lifetimeValueCents: number;
    outstandingCents: number;
    lastCommunication: CommRow | null;
  };
  formClient: FormClient;
  commDefaults: CommDefaults;
  work: WorkItem[];
  billing: BillingRow[];
  communications: CommRow[];
  files: FileRow[];
  companyId: string;
  blocked: boolean;
  portalHref: string;
  canDelete?: boolean;
  canManage?: boolean;
  showMoney?: boolean;
  spanish?: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"info" | "communication" | "files">("info");
  const [createOpen, setCreateOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const activeProperties = client.properties.filter((property) => !property.archived);
  const propertyLabel = activeProperties.length === 1 ? activeProperties[0]!.line1 : "—";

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
    <div className="min-w-0 space-y-4">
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
          <a className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-paper px-3 text-sm" href={portalHref} target="_blank" rel="noreferrer">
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
                <button
                  type="button"
                  className="block w-full rounded-lg px-2 py-1 text-left hover:bg-sand"
                  onClick={() => {
                    setMoreOpen(false);
                    setEditOpen(true);
                  }}
                >
                  Edit client
                </button>
                <a className="block rounded-lg px-2 py-1 hover:bg-sand" href={portalHref} target="_blank" rel="noreferrer">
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
                {canDelete ? (
                  <button
                    type="button"
                    className="block w-full rounded-lg px-2 py-1 text-left text-red-700 hover:bg-sand"
                    onClick={() => {
                      setMoreOpen(false);
                      setDeleteOpen(true);
                    }}
                  >
                    Delete client
                  </button>
                ) : null}
              </div>
            ) : null}
            {canDelete ? <DeleteClientDialog clientId={client.id} open={deleteOpen} onOpenChange={setDeleteOpen} spanish={spanish} /> : null}
          </div>
        </div>
      </div>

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

      {tab === "info" ? (
        <>
          <ClientPropertiesCard
            clientId={client.id}
            billing={{
              line1: client.billingLine1,
              line2: client.billingLine2,
              city: client.billingCity,
              state: client.billingState,
              postalCode: client.billingPostalCode,
            }}
            properties={client.properties}
            canManage={canManage}
            onEditBilling={() => setEditOpen(true)}
          />
          <ClientWorkOverview
            clientId={client.id}
            items={work}
            properties={activeProperties.map((property) => ({ id: property.id, line1: property.line1 }))}
            showMoney={showMoney}
            canCreate={!blocked}
          />
          {showMoney ? <ClientBillingCard rows={billing} balanceCents={client.outstandingCents} allowCardPayments={client.allowCardPayments} /> : null}
          <ClientContacts clientId={client.id} clientName={client.name} contacts={client.contacts} propertyLabel={propertyLabel} />
        </>
      ) : null}

      {tab === "communication" ? (
        <section className="rounded-xl border border-line bg-white p-4">
          <h2 className="text-sm font-semibold">Communication</h2>
          <ul className="mt-3 space-y-3 text-sm">
            {communications.map((row) => (
              <li key={row.id} className="border-b border-line/70 pb-2">
                <p className="font-medium">{row.subject}</p>
                <p className="text-stone-600">
                  {row.toName ? `${row.toName} · ` : ""}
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
        <section className="rounded-xl border border-line bg-white p-4">
          <h2 className="text-sm font-semibold">Files and media</h2>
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

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit client</DialogTitle>
            <DialogDescription>Billing address, contacts, and client details.</DialogDescription>
          </DialogHeader>
          <ClientForm client={formClient} defaults={commDefaults} />
        </DialogContent>
      </Dialog>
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
      <section className="rounded-xl border border-line bg-white p-4 text-sm">
        <p className="text-xs uppercase tracking-wide text-stone-500">Payment terms</p>
        <p className="mt-1 font-medium">{client.paymentTermsLabel}</p>
        <p className="mt-3 text-xs uppercase tracking-wide text-stone-500">Lead source</p>
        <p className="mt-1">{client.leadSource || "Not set"}</p>
      </section>
      <section className="rounded-xl border border-line bg-white p-4 text-sm">
        <p className="text-xs uppercase tracking-wide text-stone-500">Lifetime value</p>
        <p className="mt-1 font-serif text-3xl">{money(client.lifetimeValueCents)}</p>
        <p className="mt-3 text-xs uppercase tracking-wide text-stone-500">Current balance</p>
        <p className="mt-1 font-serif text-2xl">{money(client.outstandingCents)}</p>
      </section>
      <section className="rounded-xl border border-line bg-white p-4 text-sm">
        <p className="text-xs uppercase tracking-wide text-stone-500">Tags</p>
        <p className="mt-1">{client.tags.length ? client.tags.join(", ") : "None"}</p>
        <p className="mt-3 text-xs uppercase tracking-wide text-stone-500">Last communication</p>
        {client.lastCommunication ? (
          <p className="mt-1">
            {client.lastCommunication.subject}
            <span className="block text-stone-500">
              {client.lastCommunication.toName ? `${client.lastCommunication.toName} · ` : ""}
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
