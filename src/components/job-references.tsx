"use client";

import { useState } from "react";
import { saveJobReferencesAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function JobReferences({
  jobId,
  clientWorkOrder,
  fields,
}: {
  jobId: string;
  clientWorkOrder: string;
  fields: { id: string; label: string; value: string; documentId?: string | null }[];
}) {
  const [workOrder, setWorkOrder] = useState(clientWorkOrder);
  const [rows, setRows] = useState<{ key: string; fieldId?: string; label: string; value: string; removable: boolean; remove: boolean }[]>(fields.map((field) => ({ key: field.id, fieldId: field.id, label: field.label, value: field.value, removable: Boolean(field.documentId), remove: false })));
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <form
      className="space-y-3 rounded-2xl border border-line bg-paper p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        void saveJobReferencesAction(jobId, {
          clientWorkOrder: workOrder,
          customFields: rows.map((field) => ({ fieldId: field.fieldId, label: field.label, value: field.value, remove: field.remove })),
        }).then((result) => {
          setPending(false);
          if (!result.ok) setError(result.error);
        });
      }}
    >
      <h2 className="font-serif text-xl">References</h2>
      <div>
        <Label htmlFor="job-work-order">Work order</Label>
        <Input id="job-work-order" placeholder="Work order:" value={workOrder} onChange={(event) => setWorkOrder(event.target.value)} />
      </div>
      {rows.filter((field) => !field.remove).map((field) => (
        <div key={field.key} className="flex items-end gap-2">
          <div className="flex-1">
            {field.fieldId ? <Label htmlFor={field.key}>{field.label}</Label> : <Input aria-label="Field name" placeholder="Field name" value={field.label} onChange={(event) => setRows((current) => current.map((item) => item.key === field.key ? { ...item, label: event.target.value } : item))} />}
            <Input id={field.key} value={field.value} onChange={(event) => setRows((current) => current.map((item) => item.key === field.key ? { ...item, value: event.target.value } : item))} />
          </div>
          {field.removable || !field.fieldId ? (
            <button type="button" className="mb-2 text-sm text-stone-500" onClick={() => setRows((current) => current.map((item) => item.key === field.key ? { ...item, remove: true } : item).filter((item) => item.fieldId || !item.remove))}>Remove</button>
          ) : null}
        </div>
      ))}
      <button type="button" className="text-sm text-copper" onClick={() => setRows((current) => [...current, { key: `new-${Date.now()}`, label: "", value: "", removable: true, remove: false }])}>Add Field</button>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button type="submit" disabled={pending}>Save references</Button>
    </form>
  );
}
