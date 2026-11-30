import { DocumentForm } from "@/components/document-form";
import { PageHeader } from "@/components/page-header";
import { addDateKey, todayKey } from "@/lib/dates";
import { oneParam } from "@/lib/format";
import { prisma } from "@/lib/db";
import { clientOptions } from "@/server/clients";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "New estimate" };

export default async function NewEstimatePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const clients = await clientOptions(viewer);
  const company = await prisma.company.findUnique({ where: { id: viewer.companyId! } });
  const requestId = oneParam(params.request);
  const request = requestId
    ? await prisma.request.findFirst({ where: { id: requestId, companyId: viewer.companyId! } })
    : null;
  const today = todayKey();
  return (
    <div>
      <PageHeader eyebrow="Estimates" title="New estimate" description="Line items, tax, and discount are saved with the draft. Send it when the numbers are ready." />
      <DocumentForm
        mode="estimate"
        cancelHref="/estimates"
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          properties: client.properties.map((property) => ({
            id: property.id,
            label: property.label,
            line1: property.line1,
            city: property.city,
          })),
        }))}
        defaults={{ taxPercent: Number(company?.defaultTaxPercent ?? 0), terms: company?.estimateTerms ?? "" }}
        initial={{
          clientId: request?.clientId ?? clients[0]?.id ?? "",
          propertyId: request?.propertyId,
          title: request?.title ?? "",
          issueDate: today,
          secondaryDate: addDateKey(today, 30),
          taxPercent: Number(company?.defaultTaxPercent ?? 0),
          discountType: "NONE",
          discountPercent: 0,
          discountCents: 0,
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
