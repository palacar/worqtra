import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { DocumentPaper } from "@/components/document-paper";
import { RunButton } from "@/components/run-button";
import { SendDialog } from "@/components/send-dialog";
import { StatusBadge } from "@/components/status-badge";
import { estimateDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { clientLines, companyLines, propertyLines } from "@/lib/present";
import { readUploadDataUrl } from "@/lib/storage";
import { EstimateMoreMenu } from "@/components/record-menus";
import { QuoteThread } from "@/components/quote-thread";
import { SignedApproval } from "@/components/signed-approval";
import { decideEstimateAction, invoiceFromEstimateAction, jobFromEstimateAction } from "@/server/actions";
import { ensureClientPortalToken } from "@/server/clients";
import { getEstimate, listMessages } from "@/server/estimates";
import { listQuoteMessages } from "@/server/portal";
import { appBaseUrl } from "@/server/url";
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
  const client = await ensureClientPortalToken(estimate.clientId, estimate.companyId);
  const messages = await listMessages(estimate.companyId, estimate.id);
  const thread = await listQuoteMessages(viewer, estimate.id);
  const status = estimateDisplayStatus(estimate);
  const link = `${await appBaseUrl()}/p/e/${estimate.publicToken}`;
  const portalLink = client ? `${await appBaseUrl()}/portal/${client.portalToken}` : "";
  const portalQuote = client ? `${portalLink}/quotes/${estimate.id}` : "";
  const discount = estimate.subtotalCents - (estimate.totalCents - estimate.taxCents);
  return (
    <div>
      <div className="mb-4 flex items-center justify-end gap-2">
        <SendDialog
          kind="estimate"
          id={estimate.id}
          number={estimate.number}
          clientName={estimate.client.name}
          companyName={estimate.company.name}
          companyEmail={estimate.company.email}
          defaultTo={estimate.client.email}
          totalCents={estimate.totalCents}
          dateLabel={formatWhen(estimate.issueDate)}
        />
        <EstimateMoreMenu
          estimateId={estimate.id}
          portalHref={portalQuote || portalLink}
          email={{
            number: estimate.number,
            clientName: estimate.client.name,
            companyName: estimate.company.name,
            companyEmail: estimate.company.email,
            defaultTo: estimate.client.email,
            totalCents: estimate.totalCents,
            dateLabel: formatWhen(estimate.issueDate),
          }}
        />
      </div>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <DocumentPaper
        brandColor={estimate.company.brandColor}
        logoUrl={readUploadDataUrl(estimate.company.logoPath)}
        companyName={estimate.company.name}
        companyLines={companyLines(estimate.company)}
        docType="Estimate"
        number={estimate.number}
        status={status}
        title={estimate.title}
        billTo={clientLines(estimate.client)}
        site={propertyLines(estimate.property)}
        meta={[
          { label: "Issued", value: formatWhen(estimate.issueDate) },
          { label: "Valid through", value: estimate.expiryDate ? formatWhen(estimate.expiryDate) : "—" },
          { label: "Client link", value: estimate.status === "DRAFT" ? "Active after send" : "Ready" },
        ]}
        lines={estimate.lines.map((line) => ({
          description: line.description,
          quantity: Number(line.quantity),
          unitPriceCents: line.unitPriceCents,
          taxable: line.taxable,
        }))}
        subtotalCents={estimate.subtotalCents}
        discountCents={Math.max(0, discount)}
        taxCents={estimate.taxCents}
        taxPercent={Number(estimate.taxPercent)}
        totalCents={estimate.totalCents}
        notes={estimate.notes}
        terms={estimate.terms}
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
            <a className="text-sm text-copper" href={`/api/estimates/${estimate.id}/pdf`}>
              Download PDF
            </a>
            {estimate.status !== "DRAFT" ? <CopyLink url={link} /> : null}
            {portalLink ? (
              <>
                <a className="text-sm text-copper" href={portalLink}>
                  Open client portal
                </a>
                <CopyLink url={portalLink} label="Copy client portal link" />
              </>
            ) : null}
            {status === "SENT" || status === "VIEWED" || status === "CHANGES_REQUESTED" ? (
              <>
                <RunButton label="Mark approved" run={decideEstimateAction.bind(null, estimate.id, "APPROVED", "")} />
                <RunButton label="Mark declined" variant="ghost" run={decideEstimateAction.bind(null, estimate.id, "DECLINED", "")} />
              </>
            ) : null}
            {estimate.status !== "DECLINED" ? (
              <RunButton
                label={estimate.job ? "Open job" : "Convert to Job"}
                run={jobFromEstimateAction.bind(null, estimate.id)}
                hrefPrefix="/jobs/"
              />
            ) : null}
            {estimate.status === "APPROVED" || estimate.status === "CONVERTED" ? (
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
                {message.toEmail} · {message.status.toLowerCase()} · {formatWhen(message.createdAt, true)}
              </li>
            ))}
            {messages.length === 0 ? <li className="text-stone-500">Not emailed yet.</li> : null}
          </ul>
          {estimate.job ? (
            <Link className="mt-3 block text-sm text-copper" href={`/jobs/${estimate.job.id}`}>
              Job {estimate.job.number}
            </Link>
          ) : null}
          {estimate.request ? (
            <Link className="mt-3 block text-sm text-copper" href={`/requests/${estimate.request.id}`}>
              Request {estimate.request.number}
            </Link>
          ) : null}
        </div>
      </aside>
    </div>
    </div>
  );
}
