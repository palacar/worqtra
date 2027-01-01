import { DocumentEditor } from "@/components/document-editor";
import { listPricebook } from "@/server/pricebook";
import { PageHeader } from "@/components/page-header";
import { todayKey } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { clientOptions } from "@/server/clients";
import { listCrew } from "@/server/schedule";
import { dueDateForTerms, resolvedPaymentTerms } from "@/lib/payment-terms";
import { oneParam } from "@/lib/format";
import { peekNextNumber } from "@/server/numbers";
import { accessRole } from "@/lib/guards";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";
import { companyDisclaimer } from "@/lib/document-sections";
import { langOf } from "@/lib/i18n";

export const metadata = { title: "New invoice" };

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const clientId = oneParam((await searchParams).client) || "";
  const clients = await clientOptions(viewer);
  const company = await prisma.company.findUnique({ where: { id: viewer.companyId! } });
  const team = await listCrew(viewer);
  const fieldDefs = await prisma.documentFieldDef.findMany({ where: { companyId: viewer.companyId!, appliesTo: "INVOICE", documentId: null }, orderBy: { sortOrder: "asc" } });
  const selected = clients.find((client) => client.id === clientId);
  const paymentTerms = resolvedPaymentTerms(selected?.paymentTerms, company?.defaultPaymentTerms);
  const nextNumber = viewer.companyId ? await peekNextNumber(viewer.companyId, "invoice") : "";
  const pricebookItems = await listPricebook(viewer);
  const today = todayKey();
  if (await createsBlocked(viewer)) {
    return (
      <div>
        <PageHeader eyebrow="Invoices" title="New invoice" />
        <SuspendedCreateNotice />
      </div>
    );
  }
  return (
    <div>
      <PageHeader eyebrow="Invoices" title="New invoice" description="Use this for work that did not start as an estimate. Otherwise create the invoice from the job or estimate so the lines come along." />
      <DocumentEditor
        mode="invoice"
        lang={langOf(viewer)}
        cancelHref="/invoices"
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
        defaults={{ taxPercent: Number(company?.defaultTaxPercent ?? 0), terms: companyDisclaimer("invoice", company), paymentTerms, nextNumber }}
        initial={{
          salespersonId: viewer.userId,
          clientId,
          propertyId: selected?.properties[0]?.id,
          title: "",
          issueDate: today,
          secondaryDate: dueDateForTerms(today, paymentTerms),
          paymentTerms,
          taxPercent: Number(company?.defaultTaxPercent ?? 0),
          discountType: "NONE",
          discountPercent: 0,
          discountCents: 0,
          notes: "",
          terms: companyDisclaimer("invoice", company),
          internalNote: "",
          lines: [{ description: "", quantity: 1, unitPriceCents: 0, taxable: true }],
        }}
      />
    </div>
  );
}
