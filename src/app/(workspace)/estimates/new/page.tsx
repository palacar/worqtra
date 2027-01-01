import { NewQuoteStart } from "@/components/new-quote-start";
import { listPresets, listPricebook } from "@/server/pricebook";
import { PageHeader } from "@/components/page-header";
import { addDateKey, todayKey } from "@/lib/dates";
import { oneParam } from "@/lib/format";
import { prisma } from "@/lib/db";
import { clientOptions } from "@/server/clients";
import { listQuoteTemplates, serializeQuoteTemplate } from "@/server/quote-templates";
import { listCrew } from "@/server/schedule";
import { peekNextNumber } from "@/server/numbers";
import { accessRole } from "@/lib/guards";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";
import { loadRequestPanel } from "@/server/request-panel";
import { companyDisclaimer } from "@/lib/document-sections";
import { langOf } from "@/lib/i18n";

export const metadata = { title: "New estimate" };

export default async function NewEstimatePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const clients = await clientOptions(viewer);
  const templates = await listQuoteTemplates(viewer);
  const company = await prisma.company.findUnique({ where: { id: viewer.companyId! } });
  const team = await listCrew(viewer);
  const fieldDefs = await prisma.documentFieldDef.findMany({ where: { companyId: viewer.companyId!, appliesTo: "ESTIMATE", documentId: null }, orderBy: { sortOrder: "asc" } });
  const nextNumber = viewer.companyId ? await peekNextNumber(viewer.companyId, "estimate") : "";
  const [pricebookItems, presets] = await Promise.all([listPricebook(viewer), listPresets(viewer)]);
  const requestId = oneParam(params.request);
  const request = requestId
    ? await prisma.request.findFirst({ where: { id: requestId, companyId: viewer.companyId! } })
    : null;
  const requestPanel = await loadRequestPanel(viewer, request?.id);
  const today = todayKey();
  if (await createsBlocked(viewer)) {
    return (
      <div>
        <PageHeader eyebrow="Quotes" title="New quote" />
        <SuspendedCreateNotice />
      </div>
    );
  }
  return (
    <div>
      <PageHeader eyebrow="Quotes" title="New quote" description="Import a template or start from scratch. Client and property stay put when a template is imported." />
      <NewQuoteStart
        requestPanel={requestPanel}
        lang={langOf(viewer)}
        presets={presets.map((preset) => ({
          id: preset.id,
          name: preset.name,
          title: preset.title,
          description: preset.description,
          items: preset.items.map((item) => ({ name: item.name, description: item.description, quantity: Number(item.quantity), unitPriceCents: item.unitPriceCents })),
        }))}
        formProps={{
        mode: "estimate",
        cancelHref: "/estimates",
        templates: templates.map(serializeQuoteTemplate),
        pricebookItems: pricebookItems.filter((item) => !item.archived).map((item) => ({ id: item.id, name: item.name, description: item.description, unitPriceCents: item.unitPriceCents, taxable: item.taxable })),
        presets: presets.map((preset) => ({
          id: preset.id,
          name: preset.name,
          title: preset.title,
          description: preset.description,
          items: preset.items.map((item) => ({ name: item.name, description: item.description, quantity: Number(item.quantity), unitPriceCents: item.unitPriceCents })),
        })),
        clients: clients.map((client) => ({
          id: client.id,
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          phone: client.phone,
          billingLine1: client.billingLine1,
          billingCity: client.billingCity,
          billingState: client.billingState,
          billingPostalCode: client.billingPostalCode,
          properties: client.properties.map((property) => ({
            id: property.id,
            label: property.label,
            line1: property.line1,
            city: property.city,
            state: property.state,
            postalCode: property.postalCode,
          })),
        })),
        team: team.map((person) => ({ id: person.id, name: person.name })),
        fieldDefs: fieldDefs.map((field) => ({ id: field.id, label: field.label, documentId: field.documentId })),
        canCustomizeFields: accessRole(viewer) === "ADMIN",
        defaults: { taxPercent: Number(company?.defaultTaxPercent ?? 0), terms: companyDisclaimer("estimate", company), nextNumber },
        initial: {
          salespersonId: viewer.userId,
          clientId: request?.clientId ?? oneParam(params.client) ?? "",
          propertyId: request?.propertyId,
          title: "",
          issueDate: today,
          secondaryDate: addDateKey(today, 30),
          taxPercent: Number(company?.defaultTaxPercent ?? 0),
          discountType: "NONE",
          discountPercent: 0,
          discountCents: 0,
          descriptionOfWork: "",
          notes: "",
          terms: companyDisclaimer("estimate", company),
          internalNote: "",
          lines: [{ description: "", quantity: 1, unitPriceCents: 0, taxable: true }],
          requestId: request?.id ?? null,
        },
        }}
      />
    </div>
  );
}
