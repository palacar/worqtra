"use client";

import { lineAmountCents } from "@/lib/billing-math";
import { money } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export type LineItemDraft = {
  key: string;
  name: string;
  details: string;
  quantity: string;
  unitPrice: string;
  taxable: boolean;
};

export function LineItemEditor({
  line,
  canRemove,
  onChange,
  onRemove,
}: {
  line: LineItemDraft;
  canRemove: boolean;
  onChange: (patch: Partial<LineItemDraft>) => void;
  onRemove: () => void;
}) {
  const total = lineAmountCents({
    quantity: Number(line.quantity) || 0,
    unitPriceCents: Math.round((Number(line.unitPrice) || 0) * 100),
  });
  return (
    <div className="space-y-3 rounded-xl border border-line bg-white p-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_80px_110px_88px_auto]">
        <Input aria-label="Name" placeholder="Name" value={line.name} onChange={(event) => onChange({ name: event.target.value })} />
        <Input aria-label="Quantity" inputMode="decimal" value={line.quantity} onChange={(event) => onChange({ quantity: event.target.value })} />
        <Input
          aria-label="Unit price"
          inputMode="decimal"
          placeholder="0.00"
          value={line.unitPrice}
          onChange={(event) => onChange({ unitPrice: event.target.value })}
        />
        <p className="flex h-10 items-center justify-end text-sm tabular-nums">{money(total)}</p>
        {canRemove ? (
          <button type="button" className="h-10 text-xs text-stone-500" onClick={onRemove}>
            Remove
          </button>
        ) : (
          <span />
        )}
      </div>
      <Textarea
        aria-label="Description"
        placeholder="Description"
        rows={5}
        className="min-h-28 resize-y"
        value={line.details}
        onChange={(event) => onChange({ details: event.target.value })}
      />
      <label className="flex items-center gap-2 text-xs text-stone-600">
        <input type="checkbox" checked={line.taxable} onChange={(event) => onChange({ taxable: event.target.checked })} />
        Tax
      </label>
    </div>
  );
}
