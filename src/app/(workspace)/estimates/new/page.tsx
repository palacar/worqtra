import { DocumentForm } from "@/components/document-form";
import { PageHeader } from "@/components/page-header";
import { addDateKey, todayKey } from "@/lib/dates";
import { oneParam } from "@/lib/format";
import { prisma } from "@/lib/db";
import { clientOptions } from "@/server/clients";
import { listQuoteTemplates, serializeQuoteTemplate } from "@/server/quote-templates";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";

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
  const requestId = oneParam(params.request);
  const request = requestId
    ? await prisma.request.findFirst({ where: { id: requestId, companyId: viewer.companyId! } })
    : null;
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
      <DocumentForm
        mode="estimate"
        cancelHref="/estimates"
        templates={templates.map(serializeQuoteTemplate)}
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          phone: client.phone,
          properties: client.properties.map((property) => ({
            id: property.id,
            label: property.label,
            line1: property.line1,
            city: property.city,
            state: property.state,
            postalCode: property.postalCode,
          })),
        }))}
        defaults={{ taxPercent: Number(company?.defaultTaxPercent ?? 0), terms: company?.estimateTerms ?? "" }}
        initial={{
          clientId: request?.clientId ?? "",
          propertyId: request?.propertyId,
          title: request?.title ?? "",
          issueDate: today,
          secondaryDate: addDateKey(today, 30),
          taxPercent: Number(company?.defaultTaxPercent ?? 0),
          discountType: "NONE",
          discountPercent: 0,
          discountCents: 0,
          descriptionOfWork: request?.description ?? "",
          notes: request?.description ?? "",
          terms: company?.estimateTerms ?? "",
          internalNote: "",
          lines: [{ description: request?.title || "Labor", quantity: 1, unitPriceCents: 0, taxable: true }],
          requestId: request?.id ?? null,
        }}
      />
    </div>
  );
}
