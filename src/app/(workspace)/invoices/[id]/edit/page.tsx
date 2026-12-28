import { notFound } from "next/navigation";
import { DocumentForm } from "@/components/document-form";
import { PageHeader } from "@/components/page-header";
import { dateKeyFromUtcNoon } from "@/lib/dates";
import { clientOptions } from "@/server/clients";
import { getInvoice } from "@/server/invoices";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Edit invoice" };

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  const [invoice, clients] = await Promise.all([getInvoice(viewer, id), clientOptions(viewer)]);
  if (!invoice) notFound();
  return (
    <div>
      <PageHeader eyebrow={invoice.number} title="Edit invoice" />
      <DocumentForm
        mode="invoice"
        cancelHref={`/invoices/${invoice.id}`}
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          phone: client.phone,
          allowCardPayments: client.allowCardPayments,
          properties: client.properties.map((property) => ({ id: property.id, label: property.label, line1: property.line1, city: property.city, state: property.state, postalCode: property.postalCode })),
        }))}
        defaults={{ taxPercent: Number(invoice.taxPercent), terms: invoice.terms }}
        initial={{
          id: invoice.id,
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
            description: line.description,
            details: line.details,
            quantity: Number(line.quantity),
            unitPriceCents: line.unitPriceCents,
            taxable: line.taxable,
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
