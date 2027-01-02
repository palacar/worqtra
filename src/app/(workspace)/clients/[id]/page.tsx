import { notFound } from "next/navigation";
import { ClientDetail, ClientSidebar } from "@/components/client-detail";
import { companyCommDefaults } from "@/lib/client-identity";
import {
  billingRows,
  documentNumber,
  invoiceBucket,
  invoiceWorkStatus,
  jobBucket,
  quoteBucket,
  quoteWorkStatus,
  requestBucket,
  type WorkItem,
} from "@/lib/client-work";
import { lineAmountCents } from "@/lib/billing-math";
import { paymentTermsLabel, resolvedPaymentTerms } from "@/lib/payment-terms";
import { clientCommunications, getClient } from "@/server/clients";
import { appBaseUrl } from "@/server/url";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { accessRole, canDeleteClients } from "@/lib/guards";
import { langOf } from "@/lib/i18n";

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
  const showMoney = accessRole(viewer) !== "TECHNICIAN";
  const work: WorkItem[] = [
    ...client.requests.map((request) => ({
      id: request.id,
      kind: "request" as const,
      href: `/requests/${request.id}`,
      label: "Request",
      title: request.title,
      propertyId: request.propertyId,
      propertyStreet: request.property?.line1 ?? "",
      dateLabel: request.preferredDate ? ("Scheduled for" as const) : ("Created at" as const),
      date: (request.preferredDate ?? request.createdAt).toISOString(),
      createdAt: request.createdAt.toISOString(),
      status: request.status,
      amountCents: null,
      balanceCents: null,
      bucket: requestBucket(request.status),
    })),
    ...client.estimates.map((estimate) => ({
      id: estimate.id,
      kind: "quote" as const,
      href: `/estimates/${estimate.id}`,
      label: `Quote #${documentNumber(estimate.number)}`,
      title: estimate.title,
      propertyId: estimate.propertyId,
      propertyStreet: estimate.property?.line1 ?? "",
      dateLabel: "Created at" as const,
      date: estimate.createdAt.toISOString(),
      createdAt: estimate.createdAt.toISOString(),
      status: quoteWorkStatus(estimate),
      amountCents: estimate.totalCents,
      balanceCents: null,
      bucket: quoteBucket(estimate.status),
    })),
    ...client.jobs.map((job) => {
      const visit = job.visits[0];
      const lineTotal = job.lines.reduce((sum, line) => sum + lineAmountCents({ quantity: Number(line.quantity), unitPriceCents: line.unitPriceCents }), 0);
      return {
        id: job.id,
        kind: "job" as const,
        href: `/jobs/${job.id}`,
        label: `Job #${documentNumber(job.number)}`,
        title: job.title,
        propertyId: job.propertyId,
        propertyStreet: job.property?.line1 ?? "",
        dateLabel: visit ? ("Scheduled for" as const) : ("Created at" as const),
        date: (visit?.startsAt ?? job.createdAt).toISOString(),
        createdAt: job.createdAt.toISOString(),
        status: job.status,
        amountCents: job.estimate?.totalCents ?? (lineTotal || null),
        balanceCents: null,
        bucket: jobBucket(job.status),
      };
    }),
    ...client.invoices.map((invoice) => {
      const status = invoiceWorkStatus(invoice);
      return {
        id: invoice.id,
        kind: "invoice" as const,
        href: `/invoices/${invoice.id}`,
        label: `Invoice #${documentNumber(invoice.number)}`,
        title: invoice.title,
        propertyId: invoice.propertyId,
        propertyStreet: invoice.property?.line1 ?? "",
        dateLabel: "Due on" as const,
        date: invoice.dueDate.toISOString(),
        createdAt: invoice.createdAt.toISOString(),
        status,
        amountCents: invoice.totalCents,
        balanceCents: invoice.balanceCents,
        bucket: invoiceBucket(status === "OVERDUE" ? invoice.status : status),
      };
    }),
  ];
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
    allowCardPayments: client.allowCardPayments,
    contacts: client.contacts,
    properties: client.properties,
    lifetimeValueCents,
    outstandingCents,
    lastCommunication: communications[0] ?? null,
  };
  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <ClientDetail
          client={detail}
          formClient={{
            id: client.id,
            firstName: client.firstName,
            lastName: client.lastName,
            companyName: client.companyName,
            useCompanyNameAsPrimary: client.useCompanyNameAsPrimary,
            email: client.email,
            phone: client.phone,
            phoneType: client.phoneType,
            notes: client.notes,
            leadSource: client.leadSource,
            paymentTerms: client.paymentTerms,
            tags: client.tags,
            allowCardPayments: client.allowCardPayments,
            billingSameAsProperty: client.billingSameAsProperty,
            billingLine1: client.billingLine1,
            billingLine2: client.billingLine2,
            billingCity: client.billingCity,
            billingState: client.billingState,
            billingPostalCode: client.billingPostalCode,
            quoteFollowUpEnabled: client.quoteFollowUpEnabled,
            invoiceFollowUpEnabled: client.invoiceFollowUpEnabled,
            visitReminderEnabled: client.visitReminderEnabled,
            jobClosureFollowUpEnabled: client.jobClosureFollowUpEnabled,
            quoteFollowUpDays: client.quoteFollowUpDays,
            invoiceFollowUpDays: client.invoiceFollowUpDays,
            contacts: client.contacts.map((contact) => ({
              id: contact.id,
              firstName: contact.firstName,
              lastName: contact.lastName,
              roleTitle: contact.roleTitle,
              isPrimary: contact.isPrimary,
              emails: contact.emails.map((email) => ({ email: email.email, label: email.label })),
              phones: contact.phones.map((phone) => ({ phone: phone.phone, type: phone.type })),
            })),
            customFields: client.customFields.map((field) => ({ key: field.key, value: field.value })),
          }}
          commDefaults={companyCommDefaults(client.company)}
          work={work}
          billing={billingRows(client.invoices)}
          communications={communications}
          files={client.files.map((file) => ({
            id: file.id,
            originalName: file.originalName,
            storageKey: file.storageKey,
            createdAt: file.createdAt.toISOString(),
          }))}
          companyId={client.companyId}
          blocked={blocked}
          portalHref={portalLink}
          canDelete={canDeleteClients(viewer)}
          canManage
          showMoney={showMoney}
          spanish={langOf(viewer) === "es"}
        />
      </div>
      <ClientSidebar client={detail} />
    </div>
  );
}
