import { notFound } from "next/navigation";
import { DocumentForm } from "@/components/document-form";
import { PageHeader } from "@/components/page-header";
import { dateKeyFromUtcNoon } from "@/lib/dates";
import { clientOptions } from "@/server/clients";
import { getEstimate } from "@/server/estimates";
import { listQuoteTemplates, serializeQuoteTemplate } from "@/server/quote-templates";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Edit estimate" };

export default async function EditEstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  const [estimate, clients, templates] = await Promise.all([getEstimate(viewer, id), clientOptions(viewer), listQuoteTemplates(viewer)]);
  if (!estimate) notFound();
  return (
    <div>
      <PageHeader eyebrow={estimate.number} title="Edit quote" />
      <DocumentForm
        mode="estimate"
        cancelHref={`/estimates/${estimate.id}`}
        templates={templates.map(serializeQuoteTemplate)}
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          phone: client.phone,
          properties: client.properties.map((property) => ({ id: property.id, label: property.label, line1: property.line1, city: property.city, state: property.state, postalCode: property.postalCode })),
        }))}
        defaults={{ taxPercent: Number(estimate.taxPercent), terms: estimate.terms }}
        initial={{
          id: estimate.id,
          clientId: estimate.clientId,
          propertyId: estimate.propertyId,
          title: estimate.title,
          issueDate: dateKeyFromUtcNoon(estimate.issueDate),
          secondaryDate: estimate.expiryDate ? dateKeyFromUtcNoon(estimate.expiryDate) : null,
          taxPercent: Number(estimate.taxPercent),
          discountType: estimate.discountType,
          discountPercent: Number(estimate.discountPercent),
          discountCents: estimate.discountCents,
          descriptionOfWork: estimate.descriptionOfWork ?? "",
          notes: estimate.notes,
          terms: estimate.terms,
          internalNote: estimate.internalNote,
          lines: estimate.lines.map((line) => ({
            description: line.description,
            details: line.details,
            quantity: Number(line.quantity),
            unitPriceCents: line.unitPriceCents,
            taxable: line.taxable,
          })),
          requestId: estimate.requestId,
        }}
      />
    </div>
  );
}
