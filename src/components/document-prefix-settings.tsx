"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DocumentPrefixSettings({
  prefixes,
}: {
  prefixes: { estimatePrefix: string; invoicePrefix: string; jobPrefix: string };
}) {
  const [form, setForm] = useState(prefixes);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Document number prefixes</h2>
      <p className="text-sm text-stone-600">Leave a prefix blank to number that document type as 1, 2, 3. Existing numbers stay as they are.</p>
      {(
        [
          ["estimatePrefix", "Quote prefix"],
          ["invoicePrefix", "Invoice prefix"],
          ["jobPrefix", "Job prefix"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="grid gap-1 text-sm">
          {label}
          <Input value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />
        </label>
      ))}
      <Button
        type="button"
        onClick={() => {
          void fetch("/api/settings/document-prefixes", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(form),
          }).then((response) => setMessage(response.ok ? "Prefixes saved." : "Prefixes could not be saved."));
        }}
      >
        Save prefixes
      </Button>
      {message ? <p className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
