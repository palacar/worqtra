import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentPaper } from "@/components/document-paper";
import { InvoicePaymentOptions } from "@/components/invoice-payment-options";
import { PdfPreviewButton } from "@/components/pdf-preview";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { clientLines, companyLines, propertyLines, recipientBlock } from "@/lib/present";
import { paymentMethodLines } from "@/lib/payment-methods";
import { companyLogoSrc } from "@/lib/storage";
import { getPortalInvoice } from "@/server/portal";
import { documentCustomFields } from "@/server/document-fields";

export const metadata = { title: "Invoice" };

export default async function PortalInvoicePage({ params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const invoice = await getPortalInvoice(token, id);
  if (!invoice) notFound();
  const status = invoiceDisplayStatus(invoice);
  const customFields = await documentCustomFields(invoice.id);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/portal/${token}/invoices`} className="text-sm text-copper">
        Back to your invoices
      </Link>
      <div className="mt-4">
        <DocumentPaper
          brandColor={invoice.company.brandColor}
          logoUrl={companyLogoSrc(invoice.company)}
          companyName={invoice.company.name}
          company={invoice.company}
          companyLines={companyLines(invoice.company)}
          docType="Invoice"
          number={invoice.number}
          status={status}
          title={invoice.title}
          billTo={clientLines(invoice.client)}
          site={propertyLines(invoice.property)}
          {...recipientBlock(invoice.client, invoice.property)}
          meta={[
            { label: "Issued", value: formatWhen(invoice.issueDate) },
            { label: "Due", value: formatWhen(invoice.dueDate) },
          ]}
          lines={invoice.lines.map((line) => ({
            description: line.description,
            details: line.details,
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
          notes={invoice.clientMessage || invoice.notes}
          terms={invoice.terms}
          customFields={customFields}
          workOrder={invoice.clientWorkOrder}
          paymentLines={paymentMethodLines(invoice.company, undefined, invoice.allowCardPayments)}
        />
      </div>
      {invoice.balanceCents > 0 ? (
        <div className="mt-4 space-y-3">
          <InvoicePaymentOptions
            company={invoice.company}
            invoiceId={invoice.id}
            token={invoice.publicToken}
            portalToken={token}
            unpaid
            allowCardPayments={invoice.allowCardPayments}
          />
          <Link className="inline-block text-sm text-copper" href={`/p/i/${invoice.publicToken}`}>
            Open shareable invoice
          </Link>
          <PdfPreviewButton className="block text-sm text-copper" href={`/api/p/invoices/${invoice.publicToken}/pdf`} title={`Invoice #${invoice.number}`} />
        </div>
      ) : null}
    </div>
  );
}
