import { DocumentForm } from "@/components/document-form";
import { PageHeader } from "@/components/page-header";
import { addDateKey, todayKey } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { clientOptions } from "@/server/clients";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";

export const metadata = { title: "New invoice" };

export default async function NewInvoicePage() {
  const viewer = await requireViewer();
  const clients = await clientOptions(viewer);
  const company = await prisma.company.findUnique({ where: { id: viewer.companyId! } });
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
      <DocumentForm
        mode="invoice"
        cancelHref="/invoices"
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          phone: client.phone,
          allowCardPayments: client.allowCardPayments,
          properties: client.properties.map((property) => ({ id: property.id, label: property.label, line1: property.line1, city: property.city, state: property.state, postalCode: property.postalCode })),
        }))}
        defaults={{ taxPercent: Number(company?.defaultTaxPercent ?? 0), terms: company?.invoiceTerms ?? "" }}
        initial={{
          clientId: "",
          title: "",
          issueDate: today,
          secondaryDate: addDateKey(today, 14),
          taxPercent: Number(company?.defaultTaxPercent ?? 0),
          discountType: "NONE",
          discountPercent: 0,
          discountCents: 0,
          notes: "",
          terms: company?.invoiceTerms ?? "",
          internalNote: "",
          lines: [{ description: "", quantity: 1, unitPriceCents: 0, taxable: true }],
        }}
      />
    </div>
  );
}
