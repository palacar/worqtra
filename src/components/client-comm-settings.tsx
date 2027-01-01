"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CommDefaults } from "@/lib/client-identity";

export function ClientCommSettings({ defaults }: { defaults: CommDefaults }) {
  const [form, setForm] = useState(defaults);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Client email defaults</h2>
      <p className="text-sm text-stone-600">New clients start with these email settings. Admins and managers can change them on each client. Email only.</p>
      {(
        [
          ["quoteFollowUpEnabled", "Outstanding quote follow-ups"],
          ["invoiceFollowUpEnabled", "Overdue invoice follow-ups"],
          ["visitReminderEnabled", "Upcoming assessment and visit reminders"],
          ["jobClosureFollowUpEnabled", "Job closure follow-ups"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form[key]}
            onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.checked }))}
          />
          {label}
        </label>
      ))}
      <label className="grid gap-1 text-sm">
        Quote follow-up days
        <Input value={form.quoteFollowUpDays.join(", ")} onChange={(event) => setForm((current) => ({ ...current, quoteFollowUpDays: event.target.value.split(/[,\s]+/).map(Number).filter(Boolean) }))} />
      </label>
      <label className="grid gap-1 text-sm">
        Overdue invoice follow-up days
        <Input value={form.invoiceFollowUpDays.join(", ")} onChange={(event) => setForm((current) => ({ ...current, invoiceFollowUpDays: event.target.value.split(/[,\s]+/).map(Number).filter(Boolean) }))} />
      </label>
      <Button
        type="button"
        onClick={() => {
          void fetch("/api/settings/client-comms", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(form),
          }).then((response) => setMessage(response.ok ? "Client email defaults saved." : "The defaults could not be saved."));
        }}
      >
        Save client email defaults
      </Button>
      {message ? <p className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
