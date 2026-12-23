"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteQuoteTemplateAction, saveQuoteTemplateAction } from "@/server/actions";
import { LineItemEditor, type LineItemDraft } from "@/components/line-item-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type ItemState = LineItemDraft;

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
          details: item.description,
          quantity: String(item.quantity),
          unitPrice: (item.unitPriceCents / 100).toFixed(2),
          taxable: item.taxable,
        }))
      : [{ key: "item-0", name: "", details: "", quantity: "1", unitPrice: "", taxable: true }],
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
          description: item.details,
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
                { key: `item-${Date.now()}`, name: "", details: "", quantity: "1", unitPrice: "", taxable: true },
              ])
            }
          >
            Add line
          </Button>
        </div>
        {items.map((item) => (
          <LineItemEditor
            key={item.key}
            line={item}
            canRemove={items.length > 1}
            onChange={(patch) => updateItem(item.key, patch)}
            onRemove={() => setItems((current) => current.filter((row) => row.key !== item.key))}
          />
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
