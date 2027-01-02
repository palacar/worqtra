import { StatusBadge } from "@/components/status-badge";
import { formatQty, money } from "@/lib/format";
import { lineAmountCents } from "@/lib/billing-math";
import { DocumentThumbs } from "@/components/document-thumbs";
import { companyHeaderLines, descriptionBlocks, DOC_CHARCOAL, isOptionalLine } from "@/lib/document-brand";

export type PaperLine = {
  description: string;
  details?: string | null;
  quantity: number;
  unitPriceCents: number;
  taxable: boolean;
  images?: { id: string; caption: string }[];
};

export function DocumentPaper({
  logoUrl,
  companyName,
  company,
  companyLines,
  docType,
  number,
  status,
  billTo,
  site,
  recipientName,
  billingLines,
  serviceLines,
  meta,
  lines,
  subtotalCents,
  discountCents,
  taxCents,
  totalCents,
  paidCents,
  balanceCents,
  descriptionOfWork,
  notes,
  terms,
  customFields = [],
  workOrder = "",
  signature,
  images = [],
  portalToken,
  hideQty = false,
  hideUnitPrice = false,
  hideLineTotal = false,
  hideTotals = false,
  depositLabel,
  paymentLines = [],
}: {
  brandColor?: string;
  logoUrl?: string | null;
  companyName: string;
  company?: {
    addressLine?: string | null;
    city?: string | null;
    state?: string | null;
    postalCode?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
  };
  companyLines: string[];
  docType: "Estimate" | "Invoice";
  number: string;
  status: string;
  title?: string;
  billTo: string[];
  site: string[];
  recipientName?: string;
  billingLines?: string[];
  serviceLines?: string[];
  meta: { label: string; value: string }[];
  lines: PaperLine[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  taxPercent: number;
  totalCents: number;
  paidCents?: number;
  balanceCents?: number;
  descriptionOfWork?: string | null;
  notes?: string;
  terms?: string;
  customFields?: { label: string; value: string }[];
  workOrder?: string;
  signature?: { name: string | null; signedAt: Date; dataUrl: string | null } | null;
  images?: { id: string; caption: string }[];
  portalToken?: string;
  hideQty?: boolean;
  hideUnitPrice?: boolean;
  hideLineTotal?: boolean;
  hideTotals?: boolean;
  depositLabel?: string;
  paymentLines?: string[];
}) {
  const header = company ? companyHeaderLines(company) : { address: companyLines[0] ?? "", contact: companyLines.slice(1).join(" | ") };
  const recipient = recipientName || billTo[0] || "";
  const billing = billingLines ?? [];
  const service = serviceLines ?? site;
  const quote = docType === "Estimate";
  const sent = meta.find((row) => row.label === "Sent on" || row.label === "Created" || row.label === "Issued");
  const due = meta.find((row) => row.label === "Due");
  const paid = status === "PAID" || (balanceCents != null && balanceCents <= 0 && (paidCents ?? 0) > 0);
  const message = notes?.trim() ?? "";

  return (
    <article className="min-w-0 overflow-x-auto bg-white text-[#1a1a1a] print:shadow-none">
      <header className="flex flex-wrap items-start gap-4 border-b border-stone-200 px-5 py-4 sm:px-8">
        {logoUrl ? (
          // Company logos are uploaded files, not remote optimized assets.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt={companyName} className="h-[42px] w-[135px] object-contain object-left" />
        ) : (
          <p className="max-w-[180px] text-[13.5px] font-bold leading-tight">{companyName}</p>
        )}
        <div className="min-w-0 flex-1 pt-1 text-xs text-stone-600">
          {header.address ? <p>{header.address}</p> : null}
          {header.contact ? <p>{header.contact}</p> : null}
        </div>
      </header>

      <div className="grid gap-6 px-5 py-5 sm:grid-cols-[minmax(0,1fr)_45%] sm:px-8">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: DOC_CHARCOAL }}>Recipient:</p>
          <p className="mt-1 text-[17px] font-bold leading-tight">{recipient}</p>
          {billing.map((line) => <p key={line} className="text-sm">{line}</p>)}
          {service.length ? (
            <div className="mt-3">
              <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: DOC_CHARCOAL }}>Service address:</p>
              {service.map((line) => <p key={line} className="text-sm">{line}</p>)}
            </div>
          ) : null}
        </div>
        <div className="overflow-hidden text-sm">
          <div className="flex justify-between px-3 py-2 font-bold text-white" style={{ background: DOC_CHARCOAL }}>
            <span>{quote ? "Quote" : "Invoice"} {number.startsWith("#") ? number : `#${number}`}</span>
          </div>
          {quote ? (
            <SummaryRow label={sent?.label === "Issued" ? "Sent on" : sent?.label || "Created"} value={sent?.value || "—"} />
          ) : (
            <>
              <SummaryRow label="Issued" value={sent?.value || meta.find((row) => row.label === "Issued")?.value || "—"} />
              <SummaryRow label="Due" value={due?.value || "—"} />
            </>
          )}
          {workOrder.trim() ? <SummaryRow label="Work order #" value={workOrder.trim()} /> : null}
          {customFields.filter((field) => field.value.trim()).map((field) => (
            <SummaryRow key={field.label} label={field.label} value={field.value} />
          ))}
          <div className="flex justify-between px-3 py-2 font-bold text-white" style={{ background: DOC_CHARCOAL }}>
            <span>{quote ? "Total" : "Balance due"}</span>
            <span>{money(quote ? totalCents : balanceCents ?? totalCents)}</span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto px-5 sm:px-8">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-left text-xs font-bold text-white" style={{ background: DOC_CHARCOAL }}>
              <th className="px-2 py-2">Product/Service</th>
              <th className="px-2 py-2">Description</th>
              <th className="px-2 py-2 text-right">Qty.</th>
              <th className="px-2 py-2 text-right">Unit Price</th>
              <th className="px-2 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const name = isOptionalLine(line.description, line.details) && !/\(optional\)/i.test(line.description)
                ? `${line.description} (Optional)`
                : line.description;
              return (
                <tr key={`${line.description}-${line.unitPriceCents}`} className="border-b border-stone-200 align-top">
                  <td className="px-2 py-3 font-semibold">{name}</td>
                  <td className="px-2 py-3">
                    {line.details?.trim() ? <p className="whitespace-pre-line text-stone-700">{line.details}</p> : null}
                    <DocumentThumbs images={line.images ?? []} portalToken={portalToken} />
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums">{hideQty ? "" : formatQty(line.quantity)}</td>
                  <td className="px-2 py-3 text-right tabular-nums">{hideUnitPrice ? "" : money(line.unitPriceCents)}</td>
                  <td className="px-2 py-3 text-right tabular-nums">{hideLineTotal ? "" : money(lineAmountCents(line))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {hideTotals ? null : (
        <div className="ml-auto mt-4 w-full max-w-xs space-y-1 px-5 text-sm sm:px-8">
          <Row label="Subtotal" value={money(subtotalCents)} />
          {discountCents > 0 ? <Row label="Discount" value={`-${money(discountCents)}`} /> : null}
          {taxCents > 0 ? <Row label="Tax" value={money(taxCents)} /> : null}
          <div className="flex justify-between border px-2 py-1 font-bold" style={{ borderColor: DOC_CHARCOAL }}>
            <span>Total</span>
            <span>{money(totalCents)}</span>
          </div>
          {paidCents != null ? <Row label="Payments applied" value={money(paidCents)} /> : null}
          {balanceCents != null ? <Row label="Balance due" value={money(balanceCents)} strong /> : null}
          {depositLabel ? <p className="text-right">{depositLabel}</p> : null}
          {paid ? <p className="pt-2 text-right text-lg font-bold text-green-700">PAID</p> : null}
        </div>
      )}

      <div className="space-y-5 px-5 py-6 sm:px-8">
        {descriptionOfWork?.trim() ? <TextBlock title="Introduction" body={descriptionOfWork} /> : null}
        {images.length ? (
          <div>
            <h2 className="text-base font-bold" style={{ color: DOC_CHARCOAL }}>Images</h2>
            <DocumentThumbs images={images} portalToken={portalToken} />
          </div>
        ) : null}
        {message ? <TextBlock body={message} /> : null}
        {!quote && paymentLines.length ? <TextBlock title="Payment instructions" body={paymentLines.join("\n")} /> : null}
        {terms?.trim() ? <TextBlock body={terms} /> : null}
        {signature ? (
          <div>
            <h2 className="text-base font-bold" style={{ color: DOC_CHARCOAL }}>Approval</h2>
            <p className="mt-1 text-sm">{signature.name ?? "Client"} · {signature.signedAt.toLocaleString("en-US", { timeZone: "America/Chicago" })}</p>
            {signature.dataUrl ? (
              // Signature images are stored data URLs, not remote files.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={signature.dataUrl} alt="" className="mt-2 h-16 w-auto" />
            ) : null}
          </div>
        ) : null}
        <div className="pt-2">
          <StatusBadge status={status} />
        </div>
      </div>
    </article>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between bg-stone-100 px-3 py-1.5 text-xs">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function TextBlock({ title, body }: { title?: string; body: string }) {
  return (
    <section>
      {title ? <h2 className="text-base font-bold" style={{ color: DOC_CHARCOAL }}>{title}</h2> : null}
      <div className={title ? "mt-2 space-y-1 text-sm" : "space-y-1 text-sm"}>
        {descriptionBlocks(body).map((block, index) => (
          <p key={`${title ?? "text"}-${index}`} className={block.heading ? "font-bold" : "whitespace-pre-wrap"}>{block.text || "\u00a0"}</p>
        ))}
      </div>
    </section>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "font-semibold" : ""}`}>
      <span className={strong ? "" : "text-stone-500"}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
