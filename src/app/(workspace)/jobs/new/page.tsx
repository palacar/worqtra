import { DocumentEditor } from "@/components/document-editor";
import { PageHeader } from "@/components/page-header";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";
import { todayKey } from "@/lib/dates";
import { oneParam } from "@/lib/format";
import { clientOptions } from "@/server/clients";
import { listPresets, listPricebook } from "@/server/pricebook";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { peekNextNumber } from "@/server/numbers";
import { prisma } from "@/lib/db";
import { companyDisclaimer } from "@/lib/document-sections";
import { langOf } from "@/lib/i18n";

export const metadata = { title: "New job" };

export default async function NewJobPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const clientId = oneParam((await searchParams).client) || "";
  const clients = await clientOptions(viewer);
  const [pricebookItems, presets, fieldDefs] = await Promise.all([
    listPricebook(viewer),
    listPresets(viewer),
    viewer.companyId ? prisma.documentFieldDef.findMany({ where: { companyId: viewer.companyId, appliesTo: "JOB", documentId: null }, orderBy: { sortOrder: "asc" } }) : Promise.resolve([]),
  ]);
  const nextNumber = viewer.companyId ? await peekNextNumber(viewer.companyId, "job") : "";
  const company = viewer.companyId ? await prisma.company.findUnique({ where: { id: viewer.companyId } }) : null;
  const jobTerms = companyDisclaimer("job", company);
  if (await createsBlocked(viewer)) {
    return (
      <div>
        <PageHeader eyebrow="Jobs" title="New job" />
        <SuspendedCreateNotice />
      </div>
    );
  }
  return (
    <div>
      <PageHeader eyebrow="Jobs" title="New job" description="Start a job without waiting for a quote." />
      <DocumentEditor
        mode="job"
        lang={langOf(viewer)}
        cancelHref="/jobs"
        pricebookItems={pricebookItems.filter((item) => !item.archived).map((item) => ({ id: item.id, name: item.name, description: item.description, unitPriceCents: item.unitPriceCents, taxable: item.taxable }))}
        presets={presets.map((preset) => ({
          id: preset.id,
          name: preset.name,
          title: preset.title,
          description: preset.description,
          items: preset.items.map((item) => ({ name: item.name, description: item.description, quantity: Number(item.quantity), unitPriceCents: item.unitPriceCents })),
        }))}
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
          properties: client.properties.map((property) => ({
            id: property.id,
            label: property.label,
            line1: property.line1,
            city: property.city,
            state: property.state,
            postalCode: property.postalCode,
          })),
        }))}
        fieldDefs={fieldDefs.map((field) => ({ id: field.id, label: field.label, documentId: field.documentId }))}
        defaults={{ taxPercent: 0, terms: jobTerms, nextNumber }}
        initial={{
          clientId,
          title: "",
          issueDate: todayKey(),
          taxPercent: 0,
          discountType: "NONE",
          discountPercent: 0,
          discountCents: 0,
          notes: "",
          terms: jobTerms,
          lines: [{ description: "", quantity: 1, unitPriceCents: 0, taxable: true }],
        }}
      />
    </div>
  );
}
