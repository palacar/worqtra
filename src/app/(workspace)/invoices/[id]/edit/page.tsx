import { notFound } from "next/navigation";
import { DocumentEditor } from "@/components/document-editor";
import { PageHeader } from "@/components/page-header";
import { dateKeyFromUtcNoon } from "@/lib/dates";
import { clientOptions } from "@/server/clients";
import { listCrew } from "@/server/schedule";
import { prisma } from "@/lib/db";
import { accessRole } from "@/lib/guards";
import { getInvoice } from "@/server/invoices";
import { listPricebook } from "@/server/pricebook";
import { requireViewer } from "@/server/viewer";
import { langOf } from "@/lib/i18n";

export const metadata = { title: "Edit invoice" };

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  const [invoice, clients, team, fieldDefs, customFields, pricebookItems] = await Promise.all([
    getInvoice(viewer, id),
    clientOptions(viewer),
    listCrew(viewer),
    prisma.documentFieldDef.findMany({ where: { companyId: viewer.companyId!, appliesTo: "INVOICE", OR: [{ documentId: null }, { documentId: id }] }, orderBy: { sortOrder: "asc" } }),
    prisma.documentFieldValue.findMany({ where: { documentId: id } }),
    listPricebook(viewer),
  ]);
  if (!invoice) notFound();
  return (
    <div>
      <PageHeader eyebrow={invoice.number} title="Edit invoice" />
      <DocumentEditor
        mode="invoice"
        lang={langOf(viewer)}
        cancelHref={`/invoices/${invoice.id}`}
        pricebookItems={pricebookItems.filter((item) => !item.archived).map((item) => ({ id: item.id, name: item.name, description: item.description, unitPriceCents: item.unitPriceCents, taxable: item.taxable }))}
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          phone: client.phone,
          allowCardPayments: client.allowCardPayments,
          paymentTerms: client.paymentTerms,
          billingLine1: client.billingLine1,
          billingCity: client.billingCity,
          billingState: client.billingState,
          billingPostalCode: client.billingPostalCode,
          properties: client.properties.map((property) => ({ id: property.id, label: property.label, line1: property.line1, city: property.city, state: property.state, postalCode: property.postalCode })),
        }))}
        team={team.map((person) => ({ id: person.id, name: person.name }))}
        fieldDefs={fieldDefs.map((field) => ({ id: field.id, label: field.label, documentId: field.documentId }))}
        canCustomizeFields={accessRole(viewer) === "ADMIN"}
        defaults={{ taxPercent: Number(invoice.taxPercent), terms: invoice.terms, paymentTerms: invoice.company.defaultPaymentTerms }}
        initial={{
          id: invoice.id,
          number: invoice.number,
          paymentTerms: invoice.paymentTerms,
          salespersonId: invoice.salespersonId,
          jobNumber: invoice.job ? `Job #${invoice.job.number}` : null,
          customFields: customFields.map((field) => ({ fieldId: field.fieldId, value: field.value })),
          clientWorkOrder: invoice.clientWorkOrder,
          clientId: invoice.clientId,
          propertyId: invoice.propertyId,
          title: invoice.title,
          issueDate: dateKeyFromUtcNoon(invoice.issueDate),
          secondaryDate: dateKeyFromUtcNoon(invoice.dueDate),
          taxPercent: Number(invoice.taxPercent),
          discountType: invoice.discountType,
          discountPercent: Number(invoice.discountPercent),
          discountCents: invoice.discountCents,
          notes: invoice.notes,
          terms: invoice.terms,
          internalNote: invoice.internalNote,
          lines: invoice.lines.map((line) => ({
            id: line.id,
            description: line.description,
            details: line.details,
            quantity: Number(line.quantity),
            unitPriceCents: line.unitPriceCents,
            taxable: line.taxable,
            kind: line.kind,
          })),
          jobId: invoice.jobId,
          estimateId: invoice.estimateId,
          lockClient: Boolean(invoice.jobId),
          allowCardPayments: invoice.allowCardPayments,
        }}
      />
    </div>
  );
}
