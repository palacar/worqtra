import type { Viewport } from "next";
import { notFound } from "next/navigation";
import { CompanyBrandMark } from "@/components/company-brand-mark";
import { DocumentPaper } from "@/components/document-paper";
import { PublicDecision } from "@/components/public-forms";
import { PdfPreviewButton } from "@/components/pdf-preview";
import { SignedApproval } from "@/components/signed-approval";
import { estimateDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { onBrandText } from "@/lib/format";
import { clientLines, companyLines, propertyLines, recipientBlock } from "@/lib/present";
import { companyIconMetadata } from "@/lib/company-icons";
import { companyLogoSrc, readUploadDataUrl } from "@/lib/storage";
import { getPublicEstimate, markEstimateViewed } from "@/server/estimates";
import { documentCustomFields } from "@/server/document-fields";
import { listDocumentImages } from "@/server/document-images";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const estimate = await getPublicEstimate((await params).token);
  const company = estimate?.company.name;
  return {
    title: { absolute: company ? `Estimate · ${company}` : "Estimate" },
    ...(estimate ? companyIconMetadata(estimate.company) : {}),
  };
}

export async function generateViewport({ params }: { params: Promise<{ token: string }> }): Promise<Viewport> {
  const estimate = await getPublicEstimate((await params).token);
  return { themeColor: estimate?.company.brandColor || "#334155" };
}

export default async function PublicEstimatePage({ params }: { params: Promise<{ token: string }> }) {
  const estimate = await markEstimateViewed((await params).token);
  if (!estimate) notFound();
  const status = estimateDisplayStatus(estimate);
  const discount = Math.max(0, estimate.subtotalCents - (estimate.totalCents - estimate.taxCents));
  const decided = estimate.status === "APPROVED" || estimate.status === "DECLINED" || estimate.status === "CONVERTED";
  const logoUrl = companyLogoSrc(estimate.company);
  const customFields = await documentCustomFields(estimate.id);
  const images = await listDocumentImages(estimate.companyId, "ESTIMATE", estimate.id);
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
      <header className="mb-6 rounded-2xl px-5 py-4" style={{ background: estimate.company.brandColor, color: onBrandText(estimate.company.brandColor) }}>
        <p className="text-xs uppercase tracking-[0.16em] opacity-80">Estimate from</p>
        <div className="mt-1">
          <CompanyBrandMark
            companyName={estimate.company.name}
            logoUrl={logoUrl}
            nameClassName="font-serif text-3xl"
            logoClassName="h-12 w-auto max-w-full"
          />
        </div>
      </header>
      <DocumentPaper
        brandColor={estimate.company.brandColor}
        logoUrl={logoUrl ?? readUploadDataUrl(estimate.company.logoPath)}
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
        lines={estimate.lines.map((line) => ({ description: line.description, details: line.details, quantity: Number(line.quantity), unitPriceCents: line.unitPriceCents, taxable: line.taxable, images: images.filter((image) => image.lineId === line.id).map((image) => ({ id: image.id, caption: image.caption })) }))}
        images={images.filter((image) => !image.lineId).map((image) => ({ id: image.id, caption: image.caption }))}
        hideQty={estimate.hideQty}
        hideUnitPrice={estimate.hideUnitPrice}
        hideLineTotal={estimate.hideLineTotal}
        hideTotals={estimate.hideTotals}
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
      <div className="mt-4">
        <SignedApproval name={estimate.signedByName} signedAt={estimate.signedAt} signatureData={estimate.signatureData} />
      </div>
      <section className="no-print mt-6 rounded-2xl border border-line bg-paper p-5">
        {decided ? (
          <p className="text-sm">
            This estimate is {status === "CONVERTED" ? "approved and scheduled into a job" : status.toLowerCase()}
            {estimate.decisionName ? ` by ${estimate.decisionName}` : ""}.
            {estimate.decisionNote ? ` ${estimate.decisionNote}` : ""}
          </p>
        ) : (
          <PublicDecision token={estimate.publicToken} expired={status === "EXPIRED"} />
        )}
        <PdfPreviewButton className="mt-4 inline-block text-sm text-copper" href={`/api/p/estimates/${estimate.publicToken}/pdf`} title={`Quote #${estimate.number}`} />
      </section>
    </main>
  );
}
