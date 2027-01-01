"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { computeTotals, type DiscountType } from "@/lib/billing-math";
import { money } from "@/lib/format";
import { createJobAction, saveEstimateAction, saveInvoiceAction } from "@/server/actions";
import { ClientPicker, PropertyPicker } from "@/components/client-picker";
import { PricebookPicker, type PricebookPick } from "@/components/pricebook-picker";
import { toClientPickerOption, type ClientPickerOption } from "@/lib/client-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DocumentThumbs } from "@/components/document-thumbs";
import { initialEditorSections, sectionLabels } from "@/lib/document-sections";
import { RequestPanel } from "@/components/request-panel";
import type { RequestPanelData } from "@/server/request-panel";

type Line = {
  key: string;
  id?: string;
  name: string;
  details: string;
  quantity: string;
  unitPrice: string;
  taxable: boolean;
  kind: "ITEM" | "TEXT";
};

type DocImage = { id: string; lineId: string | null; caption: string };

export function DocumentEditor({
  mode,
  clients,
  cancelHref,
  defaults,
  initial,
  team = [],
  fieldDefs = [],
  pricebookItems = [],
  presets = [],
  requestPanel = null,
  lang = "en",
}: {
  mode: "estimate" | "invoice" | "job";
  clients: {
    id: string;
    name: string;
    companyName?: string;
    email?: string;
    phone?: string;
    billingLine1?: string;
    billingCity?: string;
    billingState?: string;
    billingPostalCode?: string;
    properties: { id: string; label: string; line1: string; city: string; state?: string; postalCode?: string }[];
  }[];
  cancelHref: string;
  defaults: { taxPercent: number; terms: string; paymentTerms?: string; nextNumber?: string };
  team?: { id: string; name: string }[];
  fieldDefs?: { id: string; label: string; documentId?: string | null }[];
  pricebookItems?: PricebookPick[];
  presets?: { id: string; name: string; title: string; description: string; items: { name: string; description: string; quantity: number; unitPriceCents: number }[] }[];
  requestPanel?: RequestPanelData | null;
  lang?: "en" | "es";
  templates?: unknown;
  canCustomizeFields?: boolean;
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
    clientMessage?: string;
    number?: string;
    paymentTerms?: string;
    salespersonId?: string | null;
    requestId?: string | null;
    customFields?: { fieldId: string; value: string }[];
    clientWorkOrder?: string;
    hideQty?: boolean;
    hideUnitPrice?: boolean;
    hideLineTotal?: boolean;
    hideTotals?: boolean;
    depositType?: string;
    depositCents?: number;
    depositPercent?: number;
    internalNote?: string;
    jobNumber?: string | null;
    jobId?: string | null;
    estimateId?: string | null;
    lockClient?: boolean;
    allowCardPayments?: boolean;
    lines: { id?: string; description: string; details?: string | null; quantity: number; unitPriceCents: number; taxable: boolean; kind?: string }[];
  };
}) {
  const router = useRouter();
  const [clientChoices, setClientChoices] = useState<ClientPickerOption[]>(
    clients.map((client) => toClientPickerOption({ ...client, email: client.email ?? "", phone: client.phone ?? "" })),
  );
  const [clientId, setClientId] = useState(initial?.clientId ?? "");
  const [propertyId, setPropertyId] = useState(initial?.propertyId ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [number, setNumber] = useState(initial?.number || defaults.nextNumber || "");
  const [salespersonId, setSalespersonId] = useState(initial?.salespersonId || "");
  const [clientWorkOrder, setClientWorkOrder] = useState(initial?.clientWorkOrder ?? "");
  const [customFields, setCustomFields] = useState<{ key: string; fieldId?: string; label: string; value: string; removable: boolean; remove: boolean }[]>(
    fieldDefs.map((field) => ({
      key: field.id,
      fieldId: field.id,
      label: field.label,
      value: initial?.customFields?.find((item) => item.fieldId === field.id)?.value ?? "",
      removable: Boolean(field.documentId),
      remove: false,
    })),
  );
  const [issueDate, setIssueDate] = useState(initial?.issueDate ?? "");
  const [secondaryDate, setSecondaryDate] = useState(initial?.secondaryDate ?? "");
  const [paymentTerms, setPaymentTerms] = useState(initial?.paymentTerms || defaults.paymentTerms || "NET_30");
  const startingSections = initialEditorSections({
    isNew: !initial?.id,
    descriptionOfWork: initial?.descriptionOfWork,
    clientMessage: initial?.clientMessage,
    terms: initial?.terms || (!initial?.id ? defaults.terms : ""),
  });
  const labels = sectionLabels(lang);
  const [showIntro, setShowIntro] = useState(startingSections.introduction);
  const [intro, setIntro] = useState(initial?.descriptionOfWork ?? "");
  const [showImages, setShowImages] = useState(startingSections.images);
  const [showAttachments, setShowAttachments] = useState(startingSections.attachments);
  const [showMessage, setShowMessage] = useState(startingSections.clientMessage);
  const [clientMessage, setClientMessage] = useState(initial?.clientMessage ?? "");
  const [showTerms, setShowTerms] = useState(startingSections.contract);
  const [terms, setTerms] = useState(initial?.id ? initial.terms : initial?.terms || defaults.terms);
  const [attachments, setAttachments] = useState<{ id: string; originalName: string }[]>([]);
  const [applyDisclaimer, setApplyDisclaimer] = useState(false);
  const [taxPercent, setTaxPercent] = useState(String(initial?.taxPercent ?? defaults.taxPercent));
  const [discountType, setDiscountType] = useState<DiscountType>(initial?.discountType ?? "NONE");
  const [discountValue, setDiscountValue] = useState(initial?.discountType === "FIXED" ? ((initial.discountCents || 0) / 100).toFixed(2) : String(initial?.discountPercent ?? ""));
  const [depositType, setDepositType] = useState(initial?.depositType || "NONE");
  const [depositValue, setDepositValue] = useState(initial?.depositType === "FIXED" ? ((initial.depositCents || 0) / 100).toFixed(2) : String(initial?.depositPercent ?? ""));
  const [hideQty, setHideQty] = useState(Boolean(initial?.hideQty));
  const [hideUnitPrice, setHideUnitPrice] = useState(Boolean(initial?.hideUnitPrice));
  const [hideLineTotal, setHideLineTotal] = useState(Boolean(initial?.hideLineTotal));
  const [hideTotals, setHideTotals] = useState(Boolean(initial?.hideTotals));
  const [clientViewOpen, setClientViewOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [lines, setLines] = useState<Line[]>(
    initial?.lines.length
      ? initial.lines.map((line, index) => ({
          key: line.id || `line-${index}`,
          id: line.id,
          name: line.description,
          details: line.details ?? "",
          quantity: String(line.quantity || 1),
          unitPrice: (line.unitPriceCents / 100).toFixed(2),
          taxable: line.taxable,
          kind: line.kind === "TEXT" ? "TEXT" : "ITEM",
        }))
      : [{ key: "line-0", name: "", details: "", quantity: "1", unitPrice: "", taxable: true, kind: "ITEM" }],
  );
  const [images, setImages] = useState<DocImage[]>([]);
  const documentType = mode === "estimate" ? "ESTIMATE" : mode === "invoice" ? "INVOICE" : "JOB";

  async function reloadImages() {
    if (!initial?.id || mode === "job") return;
    const response = await fetch(`/api/documents/images?documentType=${documentType}&documentId=${initial.id}`);
    if (!response.ok) return;
    const data = (await response.json()) as { images?: DocImage[] };
    setImages(data.images ?? []);
    if ((data.images ?? []).length) setShowImages(true);
  }

  async function reloadAttachments() {
    if (!initial?.id) return;
    const response = await fetch(`/api/documents/attachments?documentType=${documentType}&documentId=${initial.id}`);
    if (!response.ok) return;
    const data = (await response.json()) as { attachments?: { id: string; originalName: string }[] };
    setAttachments(data.attachments ?? []);
    if ((data.attachments ?? []).length) setShowAttachments(true);
  }

  useEffect(() => {
    void reloadImages();
    void reloadAttachments();
    // Load saved line photos when an existing quote or invoice is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?.id, mode]);
  const client = clientChoices.find((item) => item.id === clientId);
  const property = client?.properties.find((item) => item.id === propertyId);
  const totals = useMemo(
    () =>
      computeTotals({
        lines: lines.filter((line) => line.kind !== "TEXT").map((line) => ({
          description: line.name || "Line",
          quantity: Number(line.quantity) || 0,
          unitPriceCents: Math.round((Number(line.unitPrice) || 0) * 100),
          taxable: line.taxable,
        })),
        taxPercent: Number(taxPercent) || 0,
        discountType,
        discountPercent: discountType === "PERCENT" ? Number(discountValue) || 0 : 0,
        discountCents: discountType === "FIXED" ? Math.round((Number(discountValue) || 0) * 100) : 0,
      }),
    [lines, taxPercent, discountType, discountValue],
  );
  const saveLabel = mode === "invoice" ? "Save Invoice" : mode === "job" ? "Save Job" : "Save Quote";

  function move(index: number, direction: -1 | 1) {
    setLines((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function save(intent: "draft" | "send" | "job") {
    if (!clientId) {
      setError("Select a client.");
      return;
    }
    setPending(true);
    setError(null);
    const payloadLines = lines.map((line) => ({
      id: line.id,
      description: line.name.trim() || (line.kind === "TEXT" ? "Note" : "Line"),
      details: line.details,
      quantity: line.kind === "TEXT" ? 0 : Number(line.quantity) || 1,
      unitPriceCents: line.kind === "TEXT" ? 0 : Math.round((Number(line.unitPrice) || 0) * 100),
      taxable: line.kind === "TEXT" ? false : line.taxable,
      kind: line.kind,
    }));
    if (mode === "job") {
      const result = await createJobAction({
        clientId,
        propertyId: propertyId || null,
        title,
        description: intro,
        lines: payloadLines,
        clientMessage,
        terms,
        clientWorkOrder,
        customFields: customFields.map((field) => ({ fieldId: field.fieldId, label: field.label, value: field.value, remove: field.remove })),
        hideQty,
        hideUnitPrice,
        hideLineTotal,
        hideTotals,
      });
      setPending(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/jobs/${result.id}`);
      return;
    }
    const payload = {
      clientId,
      propertyId: propertyId || null,
      title,
      issueDate,
      number: number || undefined,
      salespersonId: salespersonId || null,
      taxPercent: Number(taxPercent) || 0,
      discountType,
      discountPercent: discountType === "PERCENT" ? Number(discountValue) || 0 : 0,
      discountCents: discountType === "FIXED" ? Math.round((Number(discountValue) || 0) * 100) : 0,
      descriptionOfWork: showIntro ? intro : "",
      notes: clientMessage,
      clientMessage,
      terms: showTerms ? terms : "",
      internalNote: "",
      hideQty,
      hideUnitPrice,
      hideLineTotal,
      hideTotals,
      clientWorkOrder,
      customFields: customFields.map((field) => ({ fieldId: field.fieldId, label: field.label, value: field.value, remove: field.remove })),
      depositType,
      depositCents: depositType === "FIXED" ? Math.round((Number(depositValue) || 0) * 100) : 0,
      depositPercent: depositType === "PERCENT" ? Number(depositValue) || 0 : 0,
      applyDisclaimer,
      lines: payloadLines,
    };
    const result =
      mode === "estimate"
        ? await saveEstimateAction({ ...payload, expiryDate: secondaryDate || null, requestId: initial?.requestId ?? null }, initial?.id)
        : await saveInvoiceAction({ ...payload, dueDate: secondaryDate, paymentTerms }, initial?.id);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (intent === "send") router.push(mode === "estimate" ? `/estimates/${result.id}` : `/invoices/${result.id}`);
    else router.push(mode === "estimate" ? `/estimates/${result.id}` : `/invoices/${result.id}`);
    void intent;
  }

  return (
    <div className="pb-40 lg:pb-28">
      <div className={requestPanel ? "lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-4" : undefined}>
      <div>
      {requestPanel ? <div className="mb-4"><RequestPanel request={requestPanel} documentId={initial?.id} documentType={mode === "job" ? "JOB" : "ESTIMATE"} placement="phone" /></div> : null}
      <Input aria-label="Title" className="mb-4 h-12 text-lg" placeholder="Title" value={title} onChange={(event) => setTitle(event.target.value)} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-paper p-4">
          <ClientPicker
            clients={clientChoices}
            clientId={clientId}
            onClientsChange={setClientChoices}
            onSelect={(nextClientId, nextPropertyId) => {
              setClientId(nextClientId);
              setPropertyId(nextPropertyId);
            }}
          />
          <div className="mt-3">
            <PropertyPicker
              client={client ?? null}
              propertyId={propertyId}
              onSelect={setPropertyId}
              onPropertyAdded={(added) => {
                setClientChoices((current) => current.map((item) => (item.id === clientId ? { ...item, properties: [...item.properties, added] } : item)));
              }}
            />
          </div>
          {client ? (
            <div className="mt-3 space-y-1 text-sm">
              <p className="font-medium">{client.name}</p>
              <p className="text-stone-600">{[client.billingLine1, client.billingCity, client.billingState, client.billingPostalCode].filter(Boolean).join(", ") || "No billing address"}</p>
              <p className="text-stone-600">{property ? `${property.line1}, ${property.city}` : "No property selected"}</p>
              <p className="text-stone-600">{client.email || "No email"}</p>
            </div>
          ) : null}
        </section>
        <section className="rounded-2xl border border-line bg-paper p-4">
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt>{mode === "invoice" ? "Invoice #" : mode === "job" ? "Job #" : "Quote #"}</dt>
              <dd className="w-40"><Input value={number} onChange={(event) => setNumber(event.target.value)} disabled={mode === "job"} /></dd>
            </div>
            {mode !== "job" ? (
              <div className="flex items-center justify-between gap-3">
                <dt>{mode === "invoice" ? "Issued" : "Sent"}</dt>
                <dd><Input type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></dd>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <dt>Schedule</dt>
                <dd><Input type="date" value={secondaryDate} onChange={(event) => setSecondaryDate(event.target.value)} /></dd>
              </div>
            )}
            {mode === "invoice" ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <dt>Payment terms</dt>
                  <dd><Input value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} /></dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt>Due date</dt>
                  <dd><Input type="date" value={secondaryDate} onChange={(event) => setSecondaryDate(event.target.value)} /></dd>
                </div>
              </>
            ) : null}
            {mode !== "job" ? (
              <div className="flex items-center justify-between gap-3">
                <dt>Salesperson</dt>
                <dd>
                  <select className="h-10 rounded-full border border-line px-3 text-sm" value={salespersonId} onChange={(event) => setSalespersonId(event.target.value)}>
                    <option value="">Unassigned</option>
                    {team.map((person) => (
                      <option key={person.id} value={person.id}>{person.name}</option>
                    ))}
                  </select>
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <dt className="sr-only">Work order</dt>
              <dd className="w-full"><Input aria-label="Work order" placeholder="Work order:" value={clientWorkOrder} onChange={(event) => setClientWorkOrder(event.target.value)} /></dd>
            </div>
            {customFields.filter((field) => !field.remove).map((field) => (
              <div key={field.key} className="flex items-center justify-between gap-2">
                {field.fieldId ? (
                  <dt>{field.label}</dt>
                ) : (
                  <Input aria-label="Field name" placeholder="Field name" value={field.label} onChange={(event) => setCustomFields((current) => current.map((item) => item.key === field.key ? { ...item, label: event.target.value } : item))} />
                )}
                <dd className="flex items-center gap-2">
                  <Input aria-label={field.label || "Field value"} value={field.value} onChange={(event) => setCustomFields((current) => current.map((item) => item.key === field.key ? { ...item, value: event.target.value } : item))} />
                  {field.removable || !field.fieldId ? (
                    <button type="button" className="text-sm text-stone-500" onClick={() => setCustomFields((current) => current.map((item) => item.key === field.key ? { ...item, remove: true } : item).filter((item) => item.fieldId || !item.remove))}>Remove</button>
                  ) : null}
                </dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 pt-1">
              <dt>Customize</dt>
              <dd>
                <button
                  type="button"
                  className="text-sm text-copper"
                  onClick={() => setCustomFields((current) => [...current, { key: `new-${Date.now()}`, label: "", value: "", removable: true, remove: false }])}
                >
                  Add Field
                </button>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {!showIntro ? (
        <SectionChips label={labels.addSection} chips={[{ id: "introduction", label: labels.introduction, onClick: () => setShowIntro(true) }]} />
      ) : (
        <div className="mt-3 rounded-2xl border border-line bg-paper p-4">
          <div className="mb-2 flex justify-between"><Label>{labels.introduction}</Label><button type="button" aria-label={labels.remove} className="text-sm text-stone-500" onClick={() => { setShowIntro(false); setIntro(""); }}>×</button></div>
          <Textarea value={intro} onChange={(event) => setIntro(event.target.value)} />
        </div>
      )}

      <section className="mt-4 space-y-3 rounded-2xl border border-line bg-paper p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl">Service / Material</h2>
          <button type="button" className="text-sm text-copper" onClick={() => setClientViewOpen((value) => !value)}>Client view: Change</button>
        </div>
        {clientViewOpen ? (
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <label className="flex gap-2"><input type="checkbox" checked={hideQty} onChange={(event) => setHideQty(event.target.checked)} /> Hide quantities</label>
            <label className="flex gap-2"><input type="checkbox" checked={hideUnitPrice} onChange={(event) => setHideUnitPrice(event.target.checked)} /> Hide unit prices</label>
            <label className="flex gap-2"><input type="checkbox" checked={hideLineTotal} onChange={(event) => setHideLineTotal(event.target.checked)} /> Hide line totals</label>
            <label className="flex gap-2"><input type="checkbox" checked={hideTotals} onChange={(event) => setHideTotals(event.target.checked)} /> Hide totals</label>
          </div>
        ) : null}
        {lines.map((line, index) => (
          <div key={line.key} className="space-y-2 rounded-xl border border-line bg-white p-3">
            {line.kind === "TEXT" ? (
              <Textarea aria-label="Description" value={line.details} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, details: event.target.value, name: event.target.value.slice(0, 80) || "Note" } : item))} />
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_80px_110px_88px]">
                  <Input aria-label="Name" placeholder="Name" value={line.name} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, name: event.target.value } : item))} />
                  <Input aria-label="Quantity" value={line.quantity} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, quantity: event.target.value } : item))} />
                  <Input aria-label="Unit price" value={line.unitPrice} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, unitPrice: event.target.value } : item))} />
                  <p className="flex h-10 items-center justify-end text-sm">{money(Math.round((Number(line.quantity) || 0) * (Number(line.unitPrice) || 0) * 100))}</p>
                </div>
                <Textarea aria-label="Description" placeholder="Description" value={line.details} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, details: event.target.value } : item))} />
                <DocumentThumbs images={images.filter((image) => image.lineId === line.id).map((image) => ({ id: image.id, caption: image.caption }))} />
                {initial?.id && line.id && mode !== "job" ? (
                  <label className="block text-sm text-stone-600">
                    Add photo
                    <Input
                      className="mt-1"
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file || !initial.id || !line.id) return;
                        const data = new FormData();
                        data.set("documentType", documentType);
                        data.set("documentId", initial.id);
                        data.set("lineId", line.id);
                        data.set("file", file);
                        void fetch("/api/documents/images", { method: "POST", body: data }).then(() => reloadImages());
                        event.target.value = "";
                      }}
                    />
                  </label>
                ) : line.kind === "ITEM" ? (
                  <p className="text-sm text-stone-500">Save the quote to add a photo to this line.</p>
                ) : null}
              </>
            )}
            <div className="flex gap-2 text-sm">
              <button type="button" onClick={() => move(index, -1)}>Up</button>
              <button type="button" onClick={() => move(index, 1)}>Down</button>
              <button type="button" onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}>Delete</button>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((current) => [...current, { key: `line-${Date.now()}`, name: "", details: "", quantity: "1", unitPrice: "", taxable: true, kind: "ITEM" }])}>Add line item</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((current) => [...current, { key: `text-${Date.now()}`, name: "Note", details: "", quantity: "0", unitPrice: "0", taxable: false, kind: "TEXT" }])}>Add text</Button>
          <PricebookPicker items={pricebookItems} onPick={(item) => setLines((current) => [...current, { key: `pb-${Date.now()}`, name: item.name, details: item.description, quantity: "1", unitPrice: (item.unitPriceCents / 100).toFixed(2), taxable: item.taxable, kind: "ITEM" }])} />
          {presets.length ? (
            <select className="h-9 rounded-lg border border-line px-2 text-sm" defaultValue="" onChange={(event) => {
              const preset = presets.find((item) => item.id === event.target.value);
              if (!preset) return;
              setTitle(preset.title);
              setIntro(preset.description);
              setShowIntro(true);
              setLines(preset.items.map((item, index) => ({ key: `preset-${index}`, name: item.name, details: item.description, quantity: String(item.quantity), unitPrice: (item.unitPriceCents / 100).toFixed(2), taxable: true, kind: "ITEM" })));
            }}>
              <option value="">Use a preset service</option>
              {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
            </select>
          ) : null}
        </div>
      </section>

      <section className="mt-4 ml-auto max-w-sm space-y-2 rounded-2xl border border-line bg-paper p-4 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span>{money(totals.subtotalCents)}</span></div>
        <div className="flex gap-2">
          <select className="h-10 rounded-lg border border-line px-2" value={discountType} onChange={(event) => setDiscountType(event.target.value as DiscountType)}>
            <option value="NONE">Add discount</option>
            <option value="FIXED">$</option>
            <option value="PERCENT">%</option>
          </select>
          {discountType !== "NONE" ? <Input value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} /> : null}
        </div>
        <div className="flex items-center gap-2">
          <span>Add tax</span>
          <Input value={taxPercent} onChange={(event) => setTaxPercent(event.target.value)} />
        </div>
        <div className="flex justify-between font-medium"><span>Total</span><span>{money(totals.totalCents)}</span></div>
        <div className="flex gap-2">
          <select className="h-10 rounded-lg border border-line px-2" value={depositType} onChange={(event) => setDepositType(event.target.value)}>
            <option value="NONE">Add deposit or payment schedule</option>
            <option value="FIXED">Deposit $</option>
            <option value="PERCENT">Deposit %</option>
          </select>
          {depositType !== "NONE" ? <Input value={depositValue} onChange={(event) => setDepositValue(event.target.value)} /> : null}
        </div>
      </section>

      <SectionChips
        label={labels.addSection}
        chips={[
          !showAttachments ? { id: "attachments", label: labels.attachments, onClick: () => setShowAttachments(true) } : null,
          !showImages ? { id: "images", label: labels.images, onClick: () => setShowImages(true) } : null,
          !showMessage ? { id: "message", label: labels.clientMessage, onClick: () => setShowMessage(true) } : null,
          !showTerms ? { id: "contract", label: labels.contract, onClick: () => setShowTerms(true) } : null,
        ].filter((chip): chip is { id: string; label: string; onClick: () => void } => Boolean(chip))}
      />
      {showAttachments ? (
        <div className="mt-3 rounded-2xl border border-line bg-paper p-4">
          <div className="mb-2 flex justify-between"><Label>{labels.attachments}</Label><button type="button" aria-label={labels.remove} onClick={() => setShowAttachments(false)}>×</button></div>
          <p className="text-sm text-stone-600">Save the document first, then attach a PDF or photo.</p>
          <Input className="mt-2" type="file" accept="image/*,application/pdf" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (!initial?.id) {
              setError("Save the document before adding attachments.");
              return;
            }
            const data = new FormData();
            data.set("documentType", documentType);
            data.set("documentId", initial.id);
            data.set("file", file);
            void fetch("/api/documents/attachments", { method: "POST", body: data }).then(() => reloadAttachments());
            event.target.value = "";
          }} />
          <ul className="mt-2 space-y-1 text-sm">
            {attachments.map((file) => (
              <li key={file.id}><a className="text-copper" href={`/api/documents/attachments/${file.id}`}>{file.originalName}</a></li>
            ))}
          </ul>
        </div>
      ) : null}
      {showImages ? (
        <div className="mt-3 rounded-2xl border border-line bg-paper p-4">
          <div className="mb-2 flex justify-between"><Label>{labels.images}</Label><button type="button" aria-label={labels.remove} className="text-sm" onClick={() => setShowImages(false)}>×</button></div>
          <p className="text-sm text-stone-600">Save the document first, then add photos from the request, job, or your device. Each line item can also take its own photos after save.</p>
          <Input className="mt-2" type="file" accept="image/*" multiple capture="environment" onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            if (!initial?.id) {
              setError("Save the document before adding images.");
              return;
            }
            void Promise.all(files.map((file) => {
              const data = new FormData();
              data.set("documentType", mode === "estimate" ? "ESTIMATE" : mode === "invoice" ? "INVOICE" : "JOB");
              data.set("documentId", initial.id!);
              data.set("file", file);
              return fetch("/api/documents/images", { method: "POST", body: data });
            })).then(() => reloadImages());
          }} />
        </div>
      ) : null}
      {showMessage ? (
        <div className="mt-3 rounded-2xl border border-line bg-paper p-4">
          <div className="mb-2 flex justify-between"><Label>{labels.clientMessage}</Label><button type="button" aria-label={labels.remove} onClick={() => { setShowMessage(false); setClientMessage(""); }}>×</button></div>
          <Textarea value={clientMessage} onChange={(event) => setClientMessage(event.target.value)} />
        </div>
      ) : null}
      {showTerms ? (
        <div className="mt-3 rounded-2xl border border-line bg-paper p-4">
          <div className="mb-2 flex justify-between"><Label>{labels.contract}</Label><button type="button" aria-label={labels.remove} onClick={() => setShowTerms(false)}>×</button></div>
          <Textarea value={terms} onChange={(event) => setTerms(event.target.value)} />
          <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={applyDisclaimer} onChange={(event) => setApplyDisclaimer(event.target.checked)} /> Apply to all future {mode === "invoice" ? "invoices" : "quotes"}</label>
        </div>
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      </div>
      {requestPanel ? <RequestPanel request={requestPanel} documentId={initial?.id} documentType={mode === "job" ? "JOB" : "ESTIMATE"} placement="desktop" /> : null}
      </div>
      <div className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white/95 px-4 py-3 lg:bottom-0">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.push(cancelHref)}>Cancel</Button>
          <div className="relative">
            <div className="flex">
              <Button type="button" disabled={pending} onClick={() => void save("draft")}>{pending ? "Saving…" : saveLabel}</Button>
              <Button type="button" disabled={pending} onClick={() => setSaveOpen((value) => !value)} aria-label="More save options">▾</Button>
            </div>
            {saveOpen ? (
              <div className="absolute bottom-12 right-0 w-52 rounded-lg border border-line bg-white p-2 shadow">
                <button type="button" className="block w-full px-2 py-1 text-left text-sm" onClick={() => void save("send")}>Save and send</button>
                {mode === "estimate" ? <button type="button" className="block w-full px-2 py-1 text-left text-sm" onClick={() => void save("job")}>Save and convert to job</button> : null}
                <button type="button" className="block w-full px-2 py-1 text-left text-sm" onClick={() => void save("draft")}>Save as draft</button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionChips({
  label,
  chips,
}: {
  label: string;
  chips: { id: string; label: string; onClick: () => void }[];
}) {
  if (!chips.length) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 rounded-full bg-stone-100 px-3 py-2">
      <span className="text-sm text-stone-500">{label}</span>
      {chips.map((chip) => (
        <button key={chip.id} type="button" className="rounded-full border border-stone-200 bg-white px-3 py-1 text-sm text-stone-700" onClick={chip.onClick}>
          {chip.label}
        </button>
      ))}
    </div>
  );
}
