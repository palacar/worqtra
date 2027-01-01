"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Field = { id: string; label: string; appliesTo: string };

export function DocumentFieldSettings({ fields }: { fields: Field[] }) {
  const [rows, setRows] = useState(fields);
  const [label, setLabel] = useState("");
  const [appliesTo, setAppliesTo] = useState("ESTIMATE");
  const [error, setError] = useState("");

  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Default custom fields</h2>
      <p className="text-sm text-stone-600">These fields start blank on new quotes, jobs, and invoices. A field shows on the client document only after someone types a value.</p>
      <ul className="space-y-2 text-sm">
        {rows.map((field) => (
          <li key={field.id} className="flex items-center justify-between gap-3">
            <span>{field.label} · {field.appliesTo === "ESTIMATE" ? "Quotes" : field.appliesTo === "INVOICE" ? "Invoices" : "Jobs"}</span>
            <button
              type="button"
              className="text-stone-500"
              onClick={() => {
                void fetch(`/api/settings/document-fields?id=${field.id}`, { method: "DELETE" }).then((response) => {
                  if (response.ok) setRows((current) => current.filter((item) => item.id !== field.id));
                });
              }}
            >
              Remove
            </button>
          </li>
        ))}
        {rows.length === 0 ? <li className="text-stone-500">No default custom fields.</li> : null}
      </ul>
      <div className="flex flex-wrap gap-2">
        <select className="h-10 rounded-lg border border-line px-3 text-sm" value={appliesTo} onChange={(event) => setAppliesTo(event.target.value)}>
          <option value="ESTIMATE">Quotes</option>
          <option value="JOB">Jobs</option>
          <option value="INVOICE">Invoices</option>
        </select>
        <Input className="max-w-xs" placeholder="Field name" value={label} onChange={(event) => setLabel(event.target.value)} />
        <Button
          type="button"
          onClick={() => {
            setError("");
            void fetch("/api/settings/document-fields", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ appliesTo, label }),
            }).then(async (response) => {
              const body = await response.json().catch(() => null);
              if (!response.ok) {
                setError(body?.error || "The field could not be saved.");
                return;
              }
              setRows((current) => [...current, { id: body.id, label: label.trim(), appliesTo }]);
              setLabel("");
            });
          }}
        >
          Add Field
        </Button>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
