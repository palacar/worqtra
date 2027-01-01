"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ClientPortalSettings({
  settings,
}: {
  settings: {
    portalQuotesVisible: boolean;
    portalInvoicesVisible: boolean;
    requireClientSignatures: boolean;
    clientsCanRequestChanges: boolean;
  };
}) {
  const [form, setForm] = useState(settings);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Client portal</h2>
      <p className="text-sm text-stone-600">Choose what clients can see and do in their portal.</p>
      {(
        [
          ["portalQuotesVisible", "Quotes list visible to clients"],
          ["portalInvoicesVisible", "Invoices list visible to clients"],
          ["requireClientSignatures", "Require client signatures when approving a quote"],
          ["clientsCanRequestChanges", "Clients can request changes"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.checked }))} />
          {label}
        </label>
      ))}
      <Button
        type="button"
        onClick={() => {
          void fetch("/api/settings/client-portal", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(form),
          }).then((response) => setMessage(response.ok ? "Client portal settings saved." : "The portal settings could not be saved."));
        }}
      >
        Save client portal settings
      </Button>
      {message ? <p className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
