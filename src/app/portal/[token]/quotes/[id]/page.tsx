import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentPaper } from "@/components/document-paper";
import { PortalQuoteActions } from "@/components/portal-quote-actions";
import { PdfPreviewButton } from "@/components/pdf-preview";
import { SignedApproval } from "@/components/signed-approval";
import { estimateDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { clientLines, companyLines, propertyLines, recipientBlock } from "@/lib/present";
import { companyLogoSrc } from "@/lib/storage";
import { getPortalQuote, portalQuoteLabel } from "@/server/portal";
import { documentCustomFields } from "@/server/document-fields";
import { listDocumentImages } from "@/server/document-images";

export const metadata = { title: "Quote" };

export default async function PortalQuotePage({ params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const estimate = await getPortalQuote(token, id);
  if (!estimate) notFound();
  const status = estimateDisplayStatus(estimate);
  const open = status === "SENT" || status === "VIEWED" || status === "CHANGES_REQUESTED";
  const discount = Math.max(0, estimate.subtotalCents - (estimate.totalCents - estimate.taxCents));
  const customFields = await documentCustomFields(estimate.id);
  const images = await listDocumentImages(estimate.companyId, "ESTIMATE", estimate.id);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/portal/${token}/quotes`} className="text-sm text-copper">
        Back to your quotes
      </Link>
      <p className="mt-3 text-sm text-[#64748b]">{portalQuoteLabel(status)}</p>
      <div className="mt-3">
        <DocumentPaper
          brandColor={estimate.company.brandColor}
          logoUrl={companyLogoSrc(estimate.company)}
          companyName={estimate.company.name}
          company={estimate.company}
          companyLines={companyLines(estimate.company)}
          docType="Estimate"
          number={estimate.number}
          status={status}
          title={estimate.title}
          descriptionOfWork={estimate.descriptionOfWork}
          billTo={clientLines(estimate.client)}
          site={propertyLines(estimate.property)}
          {...recipientBlock(estimate.client, estimate.property)}
          meta={[
            { label: "Issued", value: formatWhen(estimate.issueDate) },
            { label: "Valid through", value: estimate.expiryDate ? formatWhen(estimate.expiryDate) : "—" },
          ]}
          lines={estimate.lines.map((line) => ({
            description: line.description,
            details: line.details,
            quantity: Number(line.quantity),
            unitPriceCents: line.unitPriceCents,
            taxable: line.taxable,
            images: images.filter((image) => image.lineId === line.id).map((image) => ({ id: image.id, caption: image.caption })),
          }))}
          images={images.filter((image) => !image.lineId).map((image) => ({ id: image.id, caption: image.caption }))}
          portalToken={token}
          hideQty={estimate.hideQty}
          hideUnitPrice={estimate.hideUnitPrice}
          hideLineTotal={estimate.hideLineTotal}
          hideTotals={estimate.hideTotals}
          depositLabel={estimate.depositType === "PERCENT" && Number(estimate.depositPercent) > 0 ? `Deposit ${Number(estimate.depositPercent)}%` : estimate.depositType === "FIXED" && estimate.depositCents > 0 ? `Deposit due` : undefined}
          subtotalCents={estimate.subtotalCents}
          discountCents={discount}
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
      </div>
      <div className="mt-4">
        <SignedApproval name={estimate.signedByName} signedAt={estimate.signedAt} signatureData={estimate.signatureData} />
      </div>
      <section className="mt-4 rounded-xl border border-[#e2e8f0] bg-white p-4">
        <h2 className="font-serif text-2xl">Messages</h2>
        <ul className="mt-3 space-y-2">
          {estimate.quoteMessages.map((message) => (
            <li key={message.id} className="rounded-lg bg-[#f8fafc] px-3 py-2 text-sm">
              <p className="text-xs text-[#64748b]">
                {message.authorName} · {formatWhen(message.createdAt, true)}
              </p>
              <p className="mt-1 whitespace-pre-wrap">{message.body}</p>
            </li>
          ))}
          {estimate.quoteMessages.length === 0 ? <li className="text-sm text-[#64748b]">No messages yet.</li> : null}
        </ul>
      </section>
      <div className="mt-4">
        <PortalQuoteActions
          token={token}
          estimateId={estimate.id}
          open={open}
          expired={status === "EXPIRED"}
          requireSignature={estimate.company.requireClientSignatures}
          canRequestChanges={estimate.company.clientsCanRequestChanges}
        />
      </div>
      <PdfPreviewButton className="mt-4 inline-block text-sm text-copper" href={`/api/p/estimates/${estimate.publicToken}/pdf`} title={`Quote #${estimate.number}`} />
    </div>
  );
}
