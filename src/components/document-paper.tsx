import { StatusBadge } from "@/components/status-badge";
import { formatQty, money } from "@/lib/format";
import { lineAmountCents } from "@/lib/billing-math";
import { DocumentThumbs } from "@/components/document-thumbs";

export type PaperLine = {
  description: string;
  details?: string | null;
  quantity: number;
  unitPriceCents: number;
  taxable: boolean;
  images?: { id: string; caption: string }[];
};

export function DocumentPaper({
  brandColor,
  logoUrl,
  companyName,
  companyLines,
  docType,
  number,
  status,
  title,
  billTo,
  site,
  meta,
  lines,
  subtotalCents,
  discountCents,
  taxCents,
  taxPercent,
  totalCents,
  paidCents,
  balanceCents,
  descriptionOfWork,
  notes,
  terms,
  customFields = [],
  signature,
  images = [],
  portalToken,
  hideQty = false,
  hideUnitPrice = false,
  hideLineTotal = false,
  hideTotals = false,
  depositLabel,
}: {
  brandColor: string;
  logoUrl?: string | null;
  companyName: string;
  companyLines: string[];
  docType: "Estimate" | "Invoice";
  number: string;
  status: string;
  title: string;
  billTo: string[];
  site: string[];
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
  signature?: { name: string | null; signedAt: Date; dataUrl: string | null } | null;
  images?: { id: string; caption: string }[];
  portalToken?: string;
  hideQty?: boolean;
  hideUnitPrice?: boolean;
  hideLineTotal?: boolean;
  hideTotals?: boolean;
  depositLabel?: string;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-paper shadow-sm">
      <div className="h-2" style={{ background: brandColor }} />
      <div className="space-y-6 p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            {logoUrl ? (
              // Company logos are uploaded files, not remote optimized assets.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt={companyName} className="mb-3 h-12 w-auto object-contain" />
            ) : null}
            <p className="font-serif text-2xl" style={{ color: brandColor }}>
              {companyName}
            </p>
            <div className="mt-1 text-sm text-stone-500">
              {companyLines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: brandColor }}>
              {docType}
            </p>
            <p className="font-serif text-3xl text-ink">{number}</p>
            <div className="mt-2">
              <StatusBadge status={status} />
            </div>
          </div>
        </div>
        <h2 className="font-serif text-xl text-ink">{title}</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Bill to</p>
            {billTo.map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Service address</p>
            {(site.length ? site : ["Same as billing"]).map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </div>
        </div>
        {customFields.length ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {customFields.map((row) => (
              <div key={row.label} className="flex justify-between gap-4 border-b border-line/70 py-1">
                <dt className="text-stone-500">{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {meta.map((row) => (
            <div key={row.label} className="flex justify-between gap-4 border-b border-line/70 py-1">
              <dt className="text-stone-500">{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-y border-line text-left text-[11px] uppercase tracking-wide text-stone-500">
                <th className="py-2 font-medium">Item</th>
                <th className="py-2 text-right font-medium">Qty</th>
                <th className="py-2 text-right font-medium">Rate</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={`${line.description}-${line.unitPriceCents}`} className="border-b border-line/80">
                  <td className="py-2 pr-3">
                    <span className="font-medium">{line.description}</span>
                    {!line.taxable ? <span className="ml-2 text-xs text-stone-400">Non-taxable</span> : null}
                    {line.details?.trim() ? <p className="mt-1 whitespace-pre-line text-stone-600">{line.details}</p> : null}
                    <DocumentThumbs images={line.images ?? []} portalToken={portalToken} />
                  </td>
                  <td className="py-2 text-right tabular-nums">{hideQty ? "" : formatQty(line.quantity)}</td>
                  <td className="py-2 text-right tabular-nums">{hideUnitPrice ? "" : money(line.unitPriceCents)}</td>
                  <td className="py-2 text-right tabular-nums">
                    {hideLineTotal ? "" : money(lineAmountCents(line))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {images.length ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Images</p>
            <DocumentThumbs images={images} portalToken={portalToken} />
          </div>
        ) : null}
        {depositLabel ? <p className="text-sm">{depositLabel}</p> : null}
        {hideTotals ? null : (
        <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
          <Row label="Subtotal" value={money(subtotalCents)} />
          {discountCents > 0 ? <Row label="Discount" value={`-${money(discountCents)}`} /> : null}
          <Row label={`Tax (${taxPercent}%)`} value={money(taxCents)} />
          <Row label="Total" value={money(totalCents)} strong color={brandColor} />
          {paidCents != null ? <Row label="Paid" value={money(paidCents)} /> : null}
          {balanceCents != null ? <Row label="Balance due" value={money(balanceCents)} strong color={brandColor} /> : null}
        </div>
        )}
        {descriptionOfWork?.trim() ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Description of Work</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">{descriptionOfWork}</p>
          </div>
        ) : null}
        {notes?.trim() ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">{notes}</p>
          </div>
        ) : null}
        {terms?.trim() ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Terms</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">{terms}</p>
          </div>
        ) : null}
        {signature ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Signed approval</p>
            <p className="mt-1 text-sm text-stone-700">
              {signature.name ?? "Client"} · {signature.signedAt.toLocaleString("en-US", { timeZone: "America/Chicago" })}
            </p>
            {signature.dataUrl ? (
              // Signature images are stored data URLs, not remote files.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={signature.dataUrl} alt="" className="mt-2 h-16 w-auto" />
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function Row({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "pt-1 text-base" : ""}`}>
      <span className={strong ? "font-semibold" : "text-stone-500"}>{label}</span>
      <span className={strong ? "font-semibold" : "tabular-nums"} style={color && strong ? { color } : undefined}>
        {value}
      </span>
    </div>
  );
}
