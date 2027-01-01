import { notFound } from "next/navigation";
import { DocumentEditor } from "@/components/document-editor";
import { PageHeader } from "@/components/page-header";
import { dateKeyFromUtcNoon } from "@/lib/dates";
import { clientOptions } from "@/server/clients";
import { getEstimate } from "@/server/estimates";
import { listQuoteTemplates, serializeQuoteTemplate } from "@/server/quote-templates";
import { listPresets, listPricebook } from "@/server/pricebook";
import { listCrew } from "@/server/schedule";
import { prisma } from "@/lib/db";
import { accessRole } from "@/lib/guards";
import { requireViewer } from "@/server/viewer";
import { loadRequestPanel } from "@/server/request-panel";
import { langOf } from "@/lib/i18n";

export const metadata = { title: "Edit estimate" };

export default async function EditEstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  const [estimate, clients, templates, team, fieldDefs, customFields, pricebookItems, presets] = await Promise.all([
    getEstimate(viewer, id),
    clientOptions(viewer),
    listQuoteTemplates(viewer),
    listCrew(viewer),
    prisma.documentFieldDef.findMany({ where: { companyId: viewer.companyId!, appliesTo: "ESTIMATE", OR: [{ documentId: null }, { documentId: id }] }, orderBy: { sortOrder: "asc" } }),
    prisma.documentFieldValue.findMany({ where: { documentId: id } }),
    listPricebook(viewer),
    listPresets(viewer),
  ]);
  if (!estimate) notFound();
  const requestPanel = await loadRequestPanel(viewer, estimate.requestId);
  return (
    <div>
      <PageHeader eyebrow={estimate.number} title="Edit quote" />
      <DocumentEditor
        mode="estimate"
        requestPanel={requestPanel}
        lang={langOf(viewer)}
        cancelHref={`/estimates/${estimate.id}`}
        templates={templates.map(serializeQuoteTemplate)}
        pricebookItems={pricebookItems.filter((item) => !item.archived).map((item) => ({ id: item.id, name: item.name, description: item.description, unitPriceCents: item.unitPriceCents, taxable: item.taxable }))}
        presets={presets.map((preset) => ({ id: preset.id, name: preset.name, title: preset.title, description: preset.description, items: preset.items.map((item) => ({ name: item.name, description: item.description, quantity: Number(item.quantity), unitPriceCents: item.unitPriceCents })) }))}
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          phone: client.phone,
          billingLine1: client.billingLine1,
          billingCity: client.billingCity,
          billingState: client.billingState,
          billingPostalCode: client.billingPostalCode,
          properties: client.properties.map((property) => ({ id: property.id, label: property.label, line1: property.line1, city: property.city, state: property.state, postalCode: property.postalCode })),
        }))}
        team={team.map((person) => ({ id: person.id, name: person.name }))}
        fieldDefs={fieldDefs.map((field) => ({ id: field.id, label: field.label, documentId: field.documentId }))}
        canCustomizeFields={accessRole(viewer) === "ADMIN"}
        defaults={{ taxPercent: Number(estimate.taxPercent), terms: estimate.terms }}
        initial={{
          id: estimate.id,
          number: estimate.number,
          salespersonId: estimate.salespersonId,
          customFields: customFields.map((field) => ({ fieldId: field.fieldId, value: field.value })),
          clientWorkOrder: estimate.clientWorkOrder,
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
            id: line.id,
            description: line.description,
            details: line.details,
            quantity: Number(line.quantity),
            unitPriceCents: line.unitPriceCents,
            taxable: line.taxable,
            kind: line.kind,
          })),
          requestId: estimate.requestId,
        }}
      />
    </div>
  );
}
