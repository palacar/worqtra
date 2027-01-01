"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { computeTotals, type DiscountType } from "@/lib/billing-math";
import { formatQty, money } from "@/lib/format";
import { saveEstimateAction, saveInvoiceAction } from "@/server/actions";
import { dueDateForTerms, PAYMENT_TERMS, paymentTermsLabel } from "@/lib/payment-terms";
import { ClientPicker, PropertyPicker } from "@/components/client-picker";
import { LineItemEditor, type LineItemDraft } from "@/components/line-item-editor";
import { PricebookPicker, type PricebookPick } from "@/components/pricebook-picker";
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
  allowCardPayments?: boolean;
  paymentTerms?: string | null;
  billingLine1?: string;
  billingCity?: string;
  billingState?: string;
  billingPostalCode?: string;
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
  team = [],
  fieldDefs = [],
  canCustomizeFields = false,
  pricebookItems = [],
  presets = [],
}: {
  mode: "estimate" | "invoice";
  clients: ClientOption[];
  cancelHref: string;
  defaults: { taxPercent: number; terms: string; paymentTerms?: string; nextNumber?: string };
  team?: { id: string; name: string }[];
  fieldDefs?: { id: string; label: string }[];
  canCustomizeFields?: boolean;
  templates?: QuoteTemplateOption[];
  pricebookItems?: PricebookPick[];
  presets?: { id: string; name: string; title: string; description: string; items: { name: string; description: string; quantity: number; unitPriceCents: number }[] }[];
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
    allowCardPayments?: boolean;
    number?: string;
    paymentTerms?: string;
    salespersonId?: string | null;
    jobNumber?: string | null;
    customFields?: { fieldId: string; value: string }[];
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
  const [clientId, setClientId] = useState(initial?.clientId ?? "");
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
  const [allowCardPayments, setAllowCardPayments] = useState(initial?.allowCardPayments ?? true);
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
  const [number, setNumber] = useState(initial?.number || defaults.nextNumber || "");
  const [paymentTerms, setPaymentTerms] = useState(initial?.paymentTerms || defaults.paymentTerms || "NET_30");
  const [salespersonId, setSalespersonId] = useState(initial?.salespersonId || "");
  const [customFields, setCustomFields] = useState<Record<string, string>>(
    Object.fromEntries((initial?.customFields ?? []).map((field) => [field.fieldId, field.value])),
  );
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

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
      number: number || undefined,
      salespersonId: salespersonId || null,
      customFields: Object.entries(customFields).map(([fieldId, value]) => ({ fieldId, value })),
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
              paymentTerms,
              jobId: initial?.jobId ?? null,
              estimateId: initial?.estimateId ?? null,
              allowCardPayments,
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
        {duplicateWarning ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            {duplicateWarning}{" "}
            <a className="text-copper underline" href={mode === "invoice" ? "/invoices" : "/estimates"}>
              Review duplicates
            </a>
          </div>
        ) : null}
        {client ? (
          <div className="rounded-xl border border-line p-3 text-sm">
            <p className="font-medium">{client.name}</p>
            <p className="text-stone-600">
              Billing address: {[client.billingLine1, client.billingCity, client.billingState, client.billingPostalCode].filter(Boolean).join(", ") || "Not set"}
            </p>
            <p className="text-stone-600">
              Property address: {client.properties.find((item) => item.id === propertyId)?.line1 || "(Same as billing address)"}
            </p>
            <p className="text-stone-600">Recipient: {client.email || "No email"}</p>
          </div>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <ClientPicker
            clients={clientChoices}
            clientId={clientId}
            disabled={initial?.lockClient}
            onClientsChange={setClientChoices}
            onSelect={(nextClientId, nextPropertyId) => {
              setClientId(nextClientId);
              if (mode === "invoice") {
                const next = clients.find((item) => item.id === nextClientId);
                setAllowCardPayments(next?.allowCardPayments !== false);
                const nextTerms = next?.paymentTerms || defaults.paymentTerms || "NET_30";
                setPaymentTerms(nextTerms);
                if (issueDate && nextTerms !== "CUSTOM") setSecondaryDate(dueDateForTerms(issueDate, nextTerms));
              }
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
            <Label htmlFor="doc-number">{mode === "invoice" ? "Invoice #" : "Quote #"}</Label>
            <Input
              id="doc-number"
              value={number}
              onChange={(event) => {
                setNumber(event.target.value);
                setDuplicateWarning(null);
              }}
              onBlur={() => {
                if (!number) return;
                void fetch(`/api/${mode === "invoice" ? "invoices" : "estimates"}/number-check?number=${encodeURIComponent(number)}&id=${initial?.id ?? ""}`)
                  .then((response) => response.json())
                  .then((body: { duplicate?: boolean }) => {
                    if (body.duplicate) setDuplicateWarning("Number already in use.");
                  })
                  .catch(() => null);
              }}
            />
          </div>
          {mode === "invoice" && initial?.jobNumber ? (
            <div>
              <Label>Invoice for</Label>
              <p className="flex h-10 items-center text-sm text-copper">{initial.jobNumber}</p>
            </div>
          ) : null}
          <div>
            <Label htmlFor="issue">Issued date</Label>
            <div className="flex gap-2">
              <Input
                id="issue"
                type="date"
                value={issueDate}
                onChange={(event) => {
                  setIssueDate(event.target.value);
                  if (mode === "invoice" && paymentTerms !== "CUSTOM") setSecondaryDate(dueDateForTerms(event.target.value, paymentTerms));
                }}
                required
              />
              <Button type="button" variant="outline" onClick={() => setIssueDate("")}>
                Clear
              </Button>
            </div>
          </div>
          {mode === "invoice" ? (
            <div>
              <Label htmlFor="payment-terms">Payment terms</Label>
              <select
                id="payment-terms"
                className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
                value={paymentTerms}
                onChange={(event) => {
                  const next = event.target.value;
                  setPaymentTerms(next);
                  if (next !== "CUSTOM" && issueDate) setSecondaryDate(dueDateForTerms(issueDate, next));
                }}
              >
                {PAYMENT_TERMS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.value === (defaults.paymentTerms || "NET_30") ? `Company default (${paymentTermsLabel(item.value)})` : item.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div>
            <Label htmlFor="secondary">{mode === "estimate" ? "Valid through" : "Due date"}</Label>
            <Input
              id="secondary"
              type="date"
              value={secondaryDate ?? ""}
              onChange={(event) => {
                setSecondaryDate(event.target.value);
                if (mode === "invoice") setPaymentTerms("CUSTOM");
              }}
              required={mode === "invoice"}
            />
          </div>
          <div>
            <Label htmlFor="salesperson">Salesperson</Label>
            <select
              id="salesperson"
              className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
              value={salespersonId}
              onChange={(event) => setSalespersonId(event.target.value)}
            >
              <option value="">Unassigned</option>
              {(team ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </div>
          {(fieldDefs ?? []).map((field) => (
            <div key={field.id}>
              <Label htmlFor={field.id}>{field.label}</Label>
              <Input
                id={field.id}
                value={customFields[field.id] ?? ""}
                onChange={(event) => setCustomFields((current) => ({ ...current, [field.id]: event.target.value }))}
              />
            </div>
          ))}
          {canCustomizeFields ? (
            <div className="sm:col-span-2">
              <button
                type="button"
                className="text-sm text-copper"
                onClick={() => {
                  const label = window.prompt("Custom field name");
                  if (!label) return;
                  void fetch("/api/settings/document-fields", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ appliesTo: mode === "invoice" ? "INVOICE" : "ESTIMATE", label }),
                  }).then(() => window.location.reload());
                }}
              >
                Customize / Add field
              </button>
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl">Line items</h2>
            <div className="flex flex-wrap gap-2">
              <PricebookPicker
                items={pricebookItems}
                onPick={(item) =>
                  setLines((current) => [
                    ...current,
                    {
                      key: `pricebook-${item.id}-${Date.now()}`,
                      name: item.name,
                      details: item.description,
                      quantity: "1",
                      unitPrice: (item.unitPriceCents / 100).toFixed(2),
                      taxable: item.taxable,
                    },
                  ])
                }
              />
              {presets.length ? (
                <select
                  className="h-9 rounded-lg border border-line px-2 text-sm"
                  defaultValue=""
                  onChange={(event) => {
                    const preset = presets.find((item) => item.id === event.target.value);
                    if (!preset) return;
                    setTitle(preset.title);
                    setDescriptionOfWork(preset.description);
                    setLines(
                      preset.items.map((item, index) => ({
                        key: `preset-${preset.id}-${index}`,
                        name: item.name,
                        details: item.description,
                        quantity: String(item.quantity),
                        unitPrice: (item.unitPriceCents / 100).toFixed(2),
                        taxable: true,
                      })),
                    );
                  }}
                >
                  <option value="">Use a preset service</option>
                  {presets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
              ) : null}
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
        {mode === "invoice" ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={allowCardPayments} onChange={(event) => setAllowCardPayments(event.target.checked)} />
            Allow card payments on this invoice
          </label>
        ) : null}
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
