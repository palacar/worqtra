"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { computeTotals, type DiscountType } from "@/lib/billing-math";
import { formatQty, money } from "@/lib/format";
import { saveEstimateAction, saveInvoiceAction } from "@/server/actions";
import { ClientPicker, PropertyPicker } from "@/components/client-picker";
import { LineItemEditor, type LineItemDraft } from "@/components/line-item-editor";
import { toClientPickerOption, type ClientPickerOption } from "@/lib/client-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type ClientOption = {
  id: string;
  name: string;
  companyName?: string;
  email?: string;
  phone?: string;
  properties: { id: string; label: string; line1: string; city: string; state?: string; postalCode?: string }[];
};

type LineState = LineItemDraft;

export type QuoteTemplateOption = {
  id: string;
  name: string;
  title: string;
  descriptionOfWork: string;
  clientNotes: string;
  items: { name: string; description: string; quantity: number; unitPriceCents: number; taxable: boolean }[];
};

export function DocumentForm({
  mode,
  clients,
  cancelHref,
  defaults,
  initial,
  templates = [],
}: {
  mode: "estimate" | "invoice";
  clients: ClientOption[];
  cancelHref: string;
  defaults: { taxPercent: number; terms: string };
  templates?: QuoteTemplateOption[];
  initial?: {
    id?: string;
    clientId: string;
    propertyId?: string | null;
    title: string;
    issueDate: string;
    secondaryDate?: string | null;
    taxPercent: number;
    discountType: DiscountType;
    discountPercent: number;
    discountCents: number;
    descriptionOfWork?: string;
    notes: string;
    terms: string;
    internalNote: string;
    lines: { description: string; details?: string | null; quantity: number; unitPriceCents: number; taxable: boolean }[];
    requestId?: string | null;
    jobId?: string | null;
    estimateId?: string | null;
    lockClient?: boolean;
  };
}) {
  const router = useRouter();
  const [clientChoices, setClientChoices] = useState<ClientPickerOption[]>(
    clients.map((client) =>
      toClientPickerOption({
        ...client,
        email: client.email ?? "",
        phone: client.phone ?? "",
      }),
    ),
  );
  const [clientId, setClientId] = useState(initial?.clientId ?? (mode === "estimate" ? "" : clients[0]?.id ?? ""));
  const [propertyId, setPropertyId] = useState(initial?.propertyId ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [issueDate, setIssueDate] = useState(initial?.issueDate ?? "");
  const [secondaryDate, setSecondaryDate] = useState(initial?.secondaryDate ?? "");
  const [taxPercent, setTaxPercent] = useState(String(initial?.taxPercent ?? defaults.taxPercent));
  const [discountType, setDiscountType] = useState<DiscountType>(initial?.discountType ?? "NONE");
  const [discountValue, setDiscountValue] = useState(
    initial?.discountType === "FIXED"
      ? (initial.discountCents / 100).toFixed(2)
      : String(initial?.discountPercent ?? ""),
  );
  const [descriptionOfWork, setDescriptionOfWork] = useState(initial?.descriptionOfWork ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [templateId, setTemplateId] = useState("");
  const [terms, setTerms] = useState(initial?.terms || defaults.terms);
  const [internalNote, setInternalNote] = useState(initial?.internalNote ?? "");
  const [lines, setLines] = useState<LineState[]>(
    initial?.lines.length
      ? initial.lines.map((line, index) => ({
          key: `line-${index}`,
          name: line.description,
          details: line.details ?? "",
          quantity: String(line.quantity),
          unitPrice: (line.unitPriceCents / 100).toFixed(2),
          taxable: line.taxable,
        }))
      : [{ key: "line-0", name: "", details: "", quantity: "1", unitPrice: "", taxable: true }],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const client = clientChoices.find((item) => item.id === clientId);
  const parsedLines = lines.map((line) => ({
    description: line.name.trim() || "Line",
    details: line.details,
    quantity: Number(line.quantity) || 0,
    unitPriceCents: Math.round((Number(line.unitPrice) || 0) * 100),
    taxable: line.taxable,
  }));
  const totals = useMemo(
    () =>
      computeTotals({
        lines: parsedLines,
        taxPercent: Number(taxPercent) || 0,
        discountType,
        discountPercent: discountType === "PERCENT" ? Number(discountValue) || 0 : 0,
        discountCents: discountType === "FIXED" ? Math.round((Number(discountValue) || 0) * 100) : 0,
      }),
    // parsedLines is rebuilt every render; the primitive inputs are the real deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, taxPercent, discountType, discountValue],
  );

  function updateLine(key: string, patch: Partial<LineState>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function importTemplate(id: string) {
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    if (title.trim() && title.trim() !== template.title) {
      const replace = window.confirm(`Replace the current title with "${template.title}"? Client and property stay as they are.`);
      if (!replace) {
        setTemplateId("");
        return;
      }
    }
    setTitle(template.title);
    setDescriptionOfWork(template.descriptionOfWork);
    setNotes(template.clientNotes);
    setLines(
      template.items.map((item, index) => ({
        key: `template-${id}-${index}`,
        name: item.name,
        details: item.description,
        quantity: String(item.quantity),
        unitPrice: (item.unitPriceCents / 100).toFixed(2),
        taxable: item.taxable,
      })),
    );
    setTemplateId(id);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!clientId) {
      setError("Select a client.");
      return;
    }
    setPending(true);
    setError(null);
    const payload = {
      clientId,
      propertyId: propertyId || null,
      title,
      issueDate,
      taxPercent: Number(taxPercent) || 0,
      discountType,
      discountPercent: discountType === "PERCENT" ? Number(discountValue) || 0 : 0,
      discountCents: discountType === "FIXED" ? Math.round((Number(discountValue) || 0) * 100) : 0,
      descriptionOfWork,
      notes,
      terms,
      internalNote,
      lines: lines.map((line) => ({
        description: line.name.trim(),
        details: line.details,
        quantity: Number(line.quantity),
        unitPriceCents: Math.round(Number(line.unitPrice) * 100),
        taxable: line.taxable,
      })),
    };
    const result =
      mode === "estimate"
        ? await saveEstimateAction(
            { ...payload, expiryDate: secondaryDate || null, requestId: initial?.requestId ?? null },
            initial?.id,
          )
        : await saveInvoiceAction(
            {
              ...payload,
              dueDate: secondaryDate,
              jobId: initial?.jobId ?? null,
              estimateId: initial?.estimateId ?? null,
            },
            initial?.id,
          );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push(mode === "estimate" ? `/estimates/${result.id}` : `/invoices/${result.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-5 rounded-2xl border border-line bg-paper p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {mode === "estimate" ? (
            <>
              <ClientPicker
                clients={clientChoices}
                clientId={clientId}
                disabled={initial?.lockClient}
                onClientsChange={setClientChoices}
                onSelect={(nextClientId, nextPropertyId) => {
                  setClientId(nextClientId);
                  setPropertyId(nextPropertyId);
                }}
              />
              <PropertyPicker
                client={client ?? null}
                propertyId={propertyId ?? ""}
                onSelect={setPropertyId}
                onPropertyAdded={(property) => {
                  setClientChoices((current) =>
                    current.map((item) => (item.id === clientId ? { ...item, properties: [...item.properties, property] } : item)),
                  );
                }}
              />
            </>
          ) : (
            <>
              <div>
                <Label htmlFor="client">Client</Label>
                <select
                  id="client"
                  className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
                  value={clientId}
                  disabled={initial?.lockClient}
                  onChange={(event) => {
                    setClientId(event.target.value);
                    setPropertyId("");
                  }}
                >
                  {clientChoices.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="property">Property</Label>
                <select
                  id="property"
                  className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
                  value={propertyId ?? ""}
                  onChange={(event) => setPropertyId(event.target.value)}
                >
                  <option value="">No property</option>
                  {client?.properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.label} · {property.line1}, {property.city}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div className="sm:col-span-2">
            <Label htmlFor="title">Title</Label>
            <Input id="title" value={title} onChange={(event) => setTitle(event.target.value)} required />
          </div>
          {mode === "estimate" ? (
            <div className="sm:col-span-2">
              <Label htmlFor="import-template">Import Template</Label>
              <select
                id="import-template"
                className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
                value={templateId}
                onChange={(event) => importTemplate(event.target.value)}
              >
                <option value="">{templates.length ? "Choose a saved template" : "No templates yet"}</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-stone-500">Importing keeps the selected client and property.</p>
            </div>
          ) : null}
          <div>
            <Label htmlFor="issue">Issue date</Label>
            <Input id="issue" type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="secondary">{mode === "estimate" ? "Valid through" : "Due date"}</Label>
            <Input
              id="secondary"
              type="date"
              value={secondaryDate ?? ""}
              onChange={(event) => setSecondaryDate(event.target.value)}
              required={mode === "invoice"}
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl">Line items</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setLines((current) => [
                  ...current,
                  { key: `line-${Date.now()}`, name: "", details: "", quantity: "1", unitPrice: "", taxable: true },
                ])
              }
            >
              Add line
            </Button>
          </div>
          {lines.map((line) => (
            <LineItemEditor
              key={line.key}
              line={line}
              canRemove={lines.length > 1}
              onChange={(patch) => updateLine(line.key, patch)}
              onRemove={() => setLines((current) => current.filter((item) => item.key !== line.key))}
            />
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="tax">Tax %</Label>
            <Input id="tax" inputMode="decimal" value={taxPercent} onChange={(event) => setTaxPercent(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="discount-type">Discount</Label>
            <select
              id="discount-type"
              className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
              value={discountType}
              onChange={(event) => setDiscountType(event.target.value as DiscountType)}
            >
              <option value="NONE">None</option>
              <option value="PERCENT">Percent</option>
              <option value="FIXED">Fixed amount</option>
            </select>
          </div>
          {discountType !== "NONE" ? (
            <div>
              <Label htmlFor="discount">{discountType === "PERCENT" ? "Percent off" : "Dollars off"}</Label>
              <Input id="discount" inputMode="decimal" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} />
            </div>
          ) : null}
        </div>
        {mode === "estimate" ? (
          <div>
            <Label htmlFor="descriptionOfWork">Description of Work</Label>
            <Textarea
              id="descriptionOfWork"
              value={descriptionOfWork}
              onChange={(event) => setDescriptionOfWork(event.target.value)}
              placeholder="What the crew will do, materials, and anything the client should expect."
            />
          </div>
        ) : null}
        <div>
          <Label htmlFor="notes">Notes for the client</Label>
          <Textarea id="notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="terms">Terms</Label>
          <Textarea id="terms" value={terms} onChange={(event) => setTerms(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="internal">Internal note</Label>
          <Textarea id="internal" value={internalNote} onChange={(event) => setInternalNote(event.target.value)} placeholder="Not printed or emailed." />
        </div>
      </div>
      <aside className="h-fit space-y-4 rounded-2xl border border-line bg-ink p-5 text-sand lg:sticky lg:top-6">
        <p className="text-xs uppercase tracking-[0.16em] text-stone-400">{mode === "estimate" ? "Estimate total" : "Invoice total"}</p>
        <p className="font-serif text-4xl text-white">{money(totals.totalCents)}</p>
        <div className="space-y-1 text-sm text-stone-300">
          <p className="flex justify-between"><span>Subtotal</span><span>{money(totals.subtotalCents)}</span></p>
          <p className="flex justify-between"><span>Discount</span><span>-{money(totals.discountTotalCents)}</span></p>
          <p className="flex justify-between"><span>Tax</span><span>{money(totals.taxCents)}</span></p>
        </div>
        <p className="text-xs text-stone-400">Qty preview {formatQty(parsedLines.reduce((sum, line) => sum + line.quantity, 0))}</p>
        {error ? <p className="text-sm text-rose-200">{error}</p> : null}
        <Button type="submit" className="w-full" disabled={pending || clients.length === 0}>
          {pending ? "Saving…" : initial?.id ? "Save changes" : "Save draft"}
        </Button>
        <Button type="button" variant="outline" className="w-full border-white/20 bg-transparent text-white hover:bg-white/10" onClick={() => router.push(cancelHref)}>
          Cancel
        </Button>
      </aside>
    </form>
  );
}
