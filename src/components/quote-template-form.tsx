"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteQuoteTemplateAction, saveQuoteTemplateAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type ItemState = { key: string; name: string; description: string; quantity: string; unitPrice: string; taxable: boolean };

export function QuoteTemplateForm({
  initial,
}: {
  initial?: {
    id: string;
    name: string;
    title: string;
    descriptionOfWork: string;
    clientNotes: string;
    items: { name: string; description: string; quantity: number; unitPriceCents: number; taxable: boolean }[];
  };
}) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [descriptionOfWork, setDescriptionOfWork] = useState(initial?.descriptionOfWork ?? "");
  const [clientNotes, setClientNotes] = useState(initial?.clientNotes ?? "");
  const [items, setItems] = useState<ItemState[]>(
    initial?.items.length
      ? initial.items.map((item, index) => ({
          key: `item-${index}`,
          name: item.name,
          description: item.description,
          quantity: String(item.quantity),
          unitPrice: (item.unitPriceCents / 100).toFixed(2),
          taxable: item.taxable,
        }))
      : [{ key: "item-0", name: "", description: "", quantity: "1", unitPrice: "", taxable: true }],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function updateItem(key: string, patch: Partial<ItemState>) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await saveQuoteTemplateAction(
      {
        name,
        title,
        descriptionOfWork,
        clientNotes,
        items: items.map((item) => ({
          name: item.name,
          description: item.description,
          quantity: Number(item.quantity),
          unitPriceCents: Math.round(Number(item.unitPrice) * 100),
          taxable: item.taxable,
        })),
      },
      initial?.id,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push("/estimates/templates");
    router.refresh();
  }

  async function onDelete() {
    if (!initial?.id || !window.confirm("Delete this template?")) return;
    setPending(true);
    const result = await deleteQuoteTemplateAction(initial.id);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push("/estimates/templates");
    router.refresh();
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-4 rounded-2xl border border-line bg-paper p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="template-name">Template name</Label>
          <Input id="template-name" value={name} onChange={(event) => setName(event.target.value)} required />
        </div>
        <div>
          <Label htmlFor="template-title">Quote title</Label>
          <Input id="template-title" value={title} onChange={(event) => setTitle(event.target.value)} required />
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
              setItems((current) => [
                ...current,
                { key: `item-${Date.now()}`, name: "", description: "", quantity: "1", unitPrice: "", taxable: true },
              ])
            }
          >
            Add line
          </Button>
        </div>
        {items.map((item) => (
          <div key={item.key} className="grid gap-2 rounded-xl border border-line p-3">
            <Input aria-label="Task name" placeholder="Task name" value={item.name} onChange={(event) => updateItem(item.key, { name: event.target.value })} />
            <Textarea
              aria-label="Line description"
              placeholder="Full description"
              value={item.description}
              onChange={(event) => updateItem(item.key, { description: event.target.value })}
            />
            <div className="grid gap-2 sm:grid-cols-[80px_110px_auto_auto]">
              <Input aria-label="Quantity" inputMode="decimal" value={item.quantity} onChange={(event) => updateItem(item.key, { quantity: event.target.value })} />
              <Input
                aria-label="Unit price"
                inputMode="decimal"
                placeholder="0.00"
                value={item.unitPrice}
                onChange={(event) => updateItem(item.key, { unitPrice: event.target.value })}
              />
              <label className="flex items-center gap-2 text-xs text-stone-600">
                <input type="checkbox" checked={item.taxable} onChange={(event) => updateItem(item.key, { taxable: event.target.checked })} />
                Tax
              </label>
              {items.length > 1 ? (
                <button type="button" className="text-xs text-stone-500" onClick={() => setItems((current) => current.filter((row) => row.key !== item.key))}>
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <div>
        <Label htmlFor="template-work">Description of Work</Label>
        <Textarea id="template-work" value={descriptionOfWork} onChange={(event) => setDescriptionOfWork(event.target.value)} />
      </div>
      <div>
        <Label htmlFor="template-notes">Notes for Client</Label>
        <Textarea id="template-notes" value={clientNotes} onChange={(event) => setClientNotes(event.target.value)} />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending}>{pending ? "Saving…" : initial ? "Save template" : "Create template"}</Button>
        {initial ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => void onDelete()}>
            Delete
          </Button>
        ) : null}
      </div>
    </form>
  );
}
