import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentPaper } from "@/components/document-paper";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { clientLines, companyLines, propertyLines } from "@/lib/present";
import { readUploadDataUrl } from "@/lib/storage";
import { getPortalInvoice } from "@/server/portal";

export const metadata = { title: "Invoice" };

export default async function PortalInvoicePage({ params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const invoice = await getPortalInvoice(token, id);
  if (!invoice) notFound();
  const status = invoiceDisplayStatus(invoice);
  return (
    <main className="mx-auto min-h-screen max-w-3xl bg-white px-4 py-8">
      <Link href={`/portal/${token}`} className="text-sm text-copper">
        Back to your portal
      </Link>
      <div className="mt-4">
        <DocumentPaper
          brandColor={invoice.company.brandColor}
          logoUrl={readUploadDataUrl(invoice.company.logoPath)}
          companyName={invoice.company.name}
          companyLines={companyLines(invoice.company)}
          docType="Invoice"
          number={invoice.number}
          status={status}
          title={invoice.title}
          billTo={clientLines(invoice.client)}
          site={propertyLines(invoice.property)}
          meta={[
            { label: "Issued", value: formatWhen(invoice.issueDate) },
            { label: "Due", value: formatWhen(invoice.dueDate) },
          ]}
          lines={invoice.lines.map((line) => ({
            description: line.description,
            quantity: Number(line.quantity),
            unitPriceCents: line.unitPriceCents,
            taxable: line.taxable,
          }))}
          subtotalCents={invoice.subtotalCents}
          discountCents={invoice.discountTotalCents}
          taxCents={invoice.taxCents}
          taxPercent={Number(invoice.taxPercent)}
          totalCents={invoice.totalCents}
          paidCents={invoice.amountPaidCents}
          balanceCents={invoice.balanceCents}
          notes={invoice.notes}
          terms={invoice.terms}
        />
      </div>
      {invoice.balanceCents > 0 ? (
        <Link className="mt-4 inline-block text-sm text-copper" href={`/p/i/${invoice.publicToken}`}>
          Pay this invoice
        </Link>
      ) : null}
    </main>
  );
}
