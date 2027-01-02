import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyQuoteLink } from "@/components/copy-quote-link";
import { DocumentPaper } from "@/components/document-paper";
import { RunButton } from "@/components/run-button";
import { SendDialog } from "@/components/send-dialog";
import { StatusBadge } from "@/components/status-badge";
import { estimateDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { quoteEmailDraft } from "@/lib/email-templates";
import { clientLines, companyLines, propertyLines, recipientBlock } from "@/lib/present";
import { readUploadDataUrl } from "@/lib/storage";
import { EstimateMoreMenu } from "@/components/record-menus";
import { PdfPreviewButton } from "@/components/pdf-preview";
import { QuoteThread } from "@/components/quote-thread";
import { SignedApproval } from "@/components/signed-approval";
import { decideEstimateAction, invoiceFromEstimateAction, jobFromEstimateAction } from "@/server/actions";
import { clientRecipientOptions, ensureClientPortalToken } from "@/server/clients";
import { documentCustomFields } from "@/server/document-fields";
import { getEstimate, listMessages } from "@/server/estimates";
import { listQuoteMessages } from "@/server/portal";
import { appBaseUrl } from "@/server/url";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Estimate ${id.slice(0, 4)}` };
}

export default async function EstimateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  const estimate = await getEstimate(viewer, id);
  if (!estimate) notFound();
  const blocked = await createsBlocked(viewer);
  const client = await ensureClientPortalToken(estimate.clientId, estimate.companyId);
  const messages = await listMessages(estimate.companyId, estimate.id);
  const thread = await listQuoteMessages(viewer, estimate.id);
  const status = estimateDisplayStatus(estimate);
  const portalLink = client ? `${await appBaseUrl()}/portal/${client.portalToken}` : "";
  const portalQuote = client ? `${portalLink}/quotes/${estimate.id}` : "";
  const discount = estimate.subtotalCents - (estimate.totalCents - estimate.taxCents);
  const emailDraft = quoteEmailDraft(estimate.company, {
    clientName: estimate.client.name,
    number: estimate.number,
    totalCents: estimate.totalCents,
    issueDate: estimate.issueDate,
  });
  const email = {
    number: estimate.number,
    clientName: estimate.client.name,
    defaultTo: estimate.client.email,
    recipients: await clientRecipientOptions(estimate.clientId, estimate.companyId),
    ...emailDraft,
  };
  const customFields = await documentCustomFields(estimate.id);
  return (
    <div>
      <div className="mb-4 flex items-center justify-end gap-2">
        <SendDialog kind="estimate" id={estimate.id} {...email} />
        <EstimateMoreMenu estimateId={estimate.id} portalHref={portalQuote || portalLink} email={email} createsBlocked={blocked} />
      </div>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <DocumentPaper
        brandColor={estimate.company.brandColor}
        logoUrl={readUploadDataUrl(estimate.company.logoPath)}
        companyName={estimate.company.name}
        company={estimate.company}
        companyLines={companyLines(estimate.company)}
        docType="Estimate"
        number={`#${estimate.number}`}
        status={status}
        title={estimate.title || "Untitled quote"}
        descriptionOfWork={estimate.descriptionOfWork}
        billTo={clientLines(estimate.client)}
        site={propertyLines(estimate.property)}
        {...recipientBlock(estimate.client, estimate.property)}
        meta={[
          { label: estimate.sentAt ? "Sent on" : "Created", value: formatWhen(estimate.sentAt ?? estimate.createdAt) },
          { label: "Valid through", value: estimate.expiryDate ? formatWhen(estimate.expiryDate) : "—" },
          { label: "Client link", value: estimate.status === "DRAFT" ? "Active after send" : "Ready" },
        ]}
        lines={estimate.lines.map((line) => ({
          description: line.description,
          details: line.details,
          quantity: Number(line.quantity),
          unitPriceCents: line.unitPriceCents,
          taxable: line.taxable,
        }))}
        subtotalCents={estimate.subtotalCents}
        discountCents={Math.max(0, discount)}
        taxCents={estimate.taxCents}
        taxPercent={Number(estimate.taxPercent)}
        totalCents={estimate.totalCents}
        notes={estimate.clientMessage || estimate.notes}
        terms={estimate.terms}
        customFields={customFields}
        workOrder={estimate.clientWorkOrder}
        signature={
          estimate.signedAt
            ? { name: estimate.signedByName, signedAt: estimate.signedAt, dataUrl: estimate.signatureData }
            : null
        }
      />
      <aside className="no-print space-y-4">
        <div className="rounded-2xl border border-line bg-paper p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-xl">Actions</h2>
            <StatusBadge status={status} />
          </div>
          <div className="flex flex-col gap-2">
            <Link className="text-sm text-copper" href={`/estimates/${estimate.id}/edit`}>
              Edit lines
            </Link>
            <PdfPreviewButton href={`/api/estimates/${estimate.id}/pdf`} title={`Quote #${estimate.number}`} />
            <CopyQuoteLink estimateId={estimate.id} />
            {portalLink ? (
              <a className="text-sm text-copper" href={portalQuote || portalLink} target="_blank" rel="noreferrer">
                Open client portal
              </a>
            ) : null}
            {status === "SENT" || status === "VIEWED" || status === "CHANGES_REQUESTED" ? (
              <>
                <RunButton label="Mark approved" run={decideEstimateAction.bind(null, estimate.id, "APPROVED", "")} />
                <RunButton label="Mark declined" variant="ghost" run={decideEstimateAction.bind(null, estimate.id, "DECLINED", "")} />
              </>
            ) : null}
            {!blocked && estimate.status !== "DECLINED" ? (
              <RunButton
                label={estimate.job ? "Open job" : "Convert to Job"}
                run={jobFromEstimateAction.bind(null, estimate.id)}
                hrefPrefix="/jobs/"
              />
            ) : null}
            {!blocked && (estimate.status === "APPROVED" || estimate.status === "CONVERTED") ? (
              <RunButton label="Create invoice" run={invoiceFromEstimateAction.bind(null, estimate.id)} hrefPrefix="/invoices/" />
            ) : null}
          </div>
          {estimate.internalNote ? <p className="mt-4 text-sm text-stone-600">Internal: {estimate.internalNote}</p> : null}
          {estimate.decisionName ? (
            <p className="mt-3 text-sm text-stone-600">
              {estimate.decisionName} {estimate.status === "DECLINED" ? "declined" : "approved"}
              {estimate.decisionNote ? ` — ${estimate.decisionNote}` : ""}
            </p>
          ) : null}
        </div>
        <SignedApproval name={estimate.signedByName} signedAt={estimate.signedAt} signatureData={estimate.signatureData} />
        <QuoteThread
          estimateId={estimate.id}
          messages={thread.map((message) => ({
            id: message.id,
            authorRole: message.authorRole,
            authorName: message.authorName,
            body: message.body,
            createdAt: message.createdAt.toISOString(),
          }))}
        />
        <div className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-xl">Delivery</h2>
          {estimate.viewedAt ? <p className="mt-2 text-sm">Viewed {formatWhen(estimate.viewedAt, true)}</p> : null}
          {estimate.portalViewedAt ? <p className="mt-2 text-sm">Viewed in Client Portal {formatWhen(estimate.portalViewedAt, true)}</p> : null}
          <ul className="mt-2 space-y-2 text-sm">
            {messages.map((message) => (
              <li key={message.id}>
                {message.toName ? `${message.toName} · ` : ""}
                {message.toEmail} · {message.status.toLowerCase()} · {formatWhen(message.createdAt, true)}
              </li>
            ))}
            {messages.length === 0 ? <li className="text-stone-500">Not emailed yet.</li> : null}
          </ul>
          {estimate.job ? (
            <Link className="mt-3 block text-sm text-copper" href={`/jobs/${estimate.job.id}`}>
              Job #{estimate.job.number}
            </Link>
          ) : null}
          {estimate.request ? (
            <Link className="mt-3 block text-sm text-copper" href={`/requests/${estimate.request.id}`}>
              Converted from request
            </Link>
          ) : null}
        </div>
      </aside>
    </div>
    </div>
  );
}
