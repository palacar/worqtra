import type { Viewport } from "next";
import { notFound } from "next/navigation";
import { CompanyBrandMark } from "@/components/company-brand-mark";
import { DocumentPaper } from "@/components/document-paper";
import { InvoicePaymentOptions } from "@/components/invoice-payment-options";
import { PdfPreviewButton } from "@/components/pdf-preview";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { money, onBrandText, oneParam } from "@/lib/format";
import { clientLines, companyLines, propertyLines, recipientBlock } from "@/lib/present";
import { paymentMethodLines } from "@/lib/payment-methods";
import { companyIconMetadata } from "@/lib/company-icons";
import { companyLogoSrc, readUploadDataUrl } from "@/lib/storage";
import { confirmCheckout, getPublicInvoice, markInvoiceViewed } from "@/server/invoices";
import { documentCustomFields } from "@/server/document-fields";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const invoice = await getPublicInvoice((await params).token);
  const company = invoice?.company.name;
  return {
    title: { absolute: company ? `Invoice · ${company}` : "Invoice" },
    ...(invoice ? companyIconMetadata(invoice.company) : {}),
  };
}

export async function generateViewport({ params }: { params: Promise<{ token: string }> }): Promise<Viewport> {
  const invoice = await getPublicInvoice((await params).token);
  return { themeColor: invoice?.company.brandColor || "#334155" };
}

export default async function PublicInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const sessionId = oneParam((await searchParams).session_id);
  if (sessionId) await confirmCheckout(token, sessionId);
  const invoice = await markInvoiceViewed(token);
  if (!invoice) notFound();
  const status = invoiceDisplayStatus(invoice);
  const logoUrl = companyLogoSrc(invoice.company);
  const customFields = await documentCustomFields(invoice.id);
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
      <header className="mb-6 rounded-2xl px-5 py-4" style={{ background: invoice.company.brandColor, color: onBrandText(invoice.company.brandColor) }}>
        <p className="text-xs uppercase tracking-[0.16em] opacity-80">Invoice from</p>
        <div className="mt-1">
          <CompanyBrandMark
            companyName={invoice.company.name}
            logoUrl={logoUrl}
            nameClassName="font-serif text-3xl"
            logoClassName="h-12 w-auto max-w-full"
          />
        </div>
        <p className="mt-1 text-sm opacity-90">Balance {money(invoice.balanceCents)}</p>
      </header>
      <DocumentPaper
        brandColor={invoice.company.brandColor}
        logoUrl={logoUrl ?? readUploadDataUrl(invoice.company.logoPath)}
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
        lines={invoice.lines.map((line) => ({ description: line.description, details: line.details, quantity: Number(line.quantity), unitPriceCents: line.unitPriceCents, taxable: line.taxable }))}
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
      <div className="no-print mt-6">
        <InvoicePaymentOptions
          company={invoice.company}
          invoiceId={invoice.id}
          token={invoice.publicToken}
          unpaid={invoice.balanceCents > 0}
          allowCardPayments={invoice.allowCardPayments}
        />
      </div>
      <section className="no-print mt-6">
        {invoice.balanceCents > 0 ? null : <p className="text-sm">This invoice is paid. Thank you.</p>}
        <PdfPreviewButton className="mt-4 inline-block text-sm text-copper" href={`/api/p/invoices/${invoice.publicToken}/pdf`} title={`Invoice #${invoice.number}`} />
      </section>
    </main>
  );
}
