import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { DocumentPaper } from "@/components/document-paper";
import { InvoiceCardToggle } from "@/components/invoice-card-toggle";
import { InvoicePaymentOptions } from "@/components/invoice-payment-options";
import { PaymentDialog } from "@/components/payment-dialog";
import { InvoiceMoreMenu } from "@/components/record-menus";
import { PdfPreviewButton } from "@/components/pdf-preview";
import { RunButton } from "@/components/run-button";
import { SendDialog } from "@/components/send-dialog";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { formatWhen, todayKey } from "@/lib/dates";
import { invoiceEmailDraft } from "@/lib/email-templates";
import { money } from "@/lib/format";
import { PAYMENT_LABEL } from "@/lib/labels";
import { clientLines, companyLines, propertyLines, recipientBlock } from "@/lib/present";
import { paymentMethodLines } from "@/lib/payment-methods";
import { readUploadDataUrl } from "@/lib/storage";
import { voidInvoiceAction } from "@/server/actions";
import { listMessages } from "@/server/estimates";
import { clientRecipientOptions, ensureClientPortalToken } from "@/server/clients";
import { documentCustomFields } from "@/server/document-fields";
import { getInvoice } from "@/server/invoices";
import { appBaseUrl } from "@/server/url";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Invoice" };

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  const invoice = await getInvoice(viewer, id);
  if (!invoice) notFound();
  const blocked = await createsBlocked(viewer);
  const messages = await listMessages(invoice.companyId, invoice.id);
  const status = invoiceDisplayStatus(invoice);
  const link = `${await appBaseUrl()}/p/i/${invoice.publicToken}`;
  const client = await ensureClientPortalToken(invoice.clientId, invoice.companyId);
  const portalInvoice = client ? `${await appBaseUrl()}/portal/${client.portalToken}/invoices/${invoice.id}` : link;
  const editable = invoice.status !== "VOID" && invoice.status !== "PAID" && invoice.amountPaidCents === 0;
  const emailDraft = invoiceEmailDraft(invoice.company, {
    clientName: invoice.client.name,
    number: invoice.number,
    totalCents: invoice.totalCents,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
  });
  const email = {
    number: invoice.number,
    clientName: invoice.client.name,
    defaultTo: invoice.client.email,
    recipients: await clientRecipientOptions(invoice.clientId, invoice.companyId),
    ...emailDraft,
  };
  const customFields = await documentCustomFields(invoice.id);
  return (
    <div>
      <div className="mb-4 flex items-center justify-end gap-2">
        {invoice.status !== "VOID" && invoice.balanceCents > 0 ? (
          <PaymentDialog invoiceId={invoice.id} balanceCents={invoice.balanceCents} today={todayKey()} label="Collect Payment" />
        ) : null}
        {invoice.status !== "VOID" ? <SendDialog kind="invoice" id={invoice.id} {...email} /> : null}
        <InvoiceMoreMenu invoiceId={invoice.id} portalHref={portalInvoice} email={email} createsBlocked={blocked} />
      </div>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <DocumentPaper
        brandColor={invoice.company.brandColor}
        logoUrl={readUploadDataUrl(invoice.company.logoPath)}
        companyName={invoice.company.name}
        company={invoice.company}
        companyLines={companyLines(invoice.company)}
        docType="Invoice"
        number={`#${invoice.number}`}
        status={status}
        title={invoice.title}
        billTo={clientLines(invoice.client)}
        site={propertyLines(invoice.property)}
        {...recipientBlock(invoice.client, invoice.property)}
        meta={[
          { label: "Issued", value: formatWhen(invoice.issueDate) },
          { label: "Due", value: formatWhen(invoice.dueDate) },
          ...(invoice.job ? [{ label: "Invoice for", value: `Job #${invoice.job.number}` }] : []),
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
      <aside className="no-print space-y-4">
        <div className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-xl">Collect</h2>
          <p className="mt-1 font-serif text-3xl">{money(invoice.balanceCents)}</p>
          <div className="mt-3 flex flex-col gap-2">
            {editable ? (
              <Link className="text-sm text-copper" href={`/invoices/${invoice.id}/edit`}>
                Edit invoice
              </Link>
            ) : null}
            <PdfPreviewButton href={`/api/invoices/${invoice.id}/pdf`} title={`Invoice #${invoice.number}`} />
            {invoice.status !== "DRAFT" && invoice.status !== "VOID" ? <CopyLink url={link} /> : null}
            {invoice.status !== "VOID" && invoice.balanceCents > 0 ? (
              <PaymentDialog invoiceId={invoice.id} balanceCents={invoice.balanceCents} today={todayKey()} label="Collect Payment" />
            ) : null}
            {invoice.amountPaidCents === 0 && invoice.status !== "VOID" ? (
              <RunButton label="Void invoice" variant="destructive" confirm="Void this invoice?" run={voidInvoiceAction.bind(null, invoice.id)} />
            ) : null}
          </div>
          {invoice.viewedAt ? <p className="mt-3 text-sm text-stone-600">Client viewed {formatWhen(invoice.viewedAt, true)}</p> : null}
          {invoice.portalViewedAt ? <p className="mt-2 text-sm text-stone-600">Viewed in Client Portal {formatWhen(invoice.portalViewedAt, true)}</p> : null}
        </div>
        <div className="rounded-2xl border border-line bg-paper p-4">
          <InvoiceCardToggle invoiceId={invoice.id} allowCardPayments={invoice.allowCardPayments} />
        </div>
        <InvoicePaymentOptions company={invoice.company} invoiceId={invoice.id} unpaid={invoice.balanceCents > 0} staffPreview allowCardPayments={invoice.allowCardPayments} />
        <div className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-xl">Payments</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {invoice.payments.map((payment) => (
              <li key={payment.id}>
                {money(payment.amountCents)} · {PAYMENT_LABEL[payment.method]} · {formatWhen(payment.receivedAt)}
                <span className="block text-xs text-stone-500">
                  {payment.source === "CLIENT" ? "Client portal" : payment.source === "STRIPE" ? "Stripe" : payment.recordedBy?.name ?? "Recorded"}{" "}
                  {payment.reference}
                </span>
              </li>
            ))}
            {invoice.payments.length === 0 ? <li className="text-stone-500">No payments yet.</li> : null}
          </ul>
          {invoice.job ? (
            <Link className="mt-3 block text-sm text-copper" href={`/jobs/${invoice.job.id}`}>
              Job {invoice.job.number}
            </Link>
          ) : null}
          {invoice.estimate ? (
            <Link className="mt-1 block text-sm text-copper" href={`/estimates/${invoice.estimate.id}`}>
              Estimate {invoice.estimate.number}
            </Link>
          ) : null}
        </div>
        <div className="rounded-2xl border border-line bg-paper p-4 text-sm">
          <h2 className="font-serif text-xl">Email log</h2>
          <ul className="mt-2 space-y-1">
            {messages.map((message) => (
              <li key={message.id}>
                {message.toName ? `${message.toName} · ` : ""}
                {message.toEmail} · {message.status.toLowerCase()}
              </li>
            ))}
            {messages.length === 0 ? <li className="text-stone-500">Not emailed yet.</li> : null}
          </ul>
        </div>
      </aside>
    </div>
    </div>
  );
}
