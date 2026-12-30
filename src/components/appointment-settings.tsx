"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

const OFFSETS = [1, 6, 12, 24];

export function AppointmentSettings({
  company,
}: {
  company: {
    reminderOffsets: number[];
    autoEmailScheduled: boolean;
    autoEmailRescheduled: boolean;
    autoEmailCanceled: boolean;
    clientReminderHours: number | null;
  };
}) {
  const [offsets, setOffsets] = useState(company.reminderOffsets ?? [24]);
  const [form, setForm] = useState(company);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    const response = await fetch("/api/settings/appointments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...form, reminderOffsets: offsets }),
    });
    setMessage(response.ok ? "Appointment settings saved." : "Appointment settings could not be saved.");
  }

  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Appointments and reminders</h2>
      <p className="text-sm text-stone-600">Technician reminders use the company timezone. Client emails stay off until you turn them on.</p>
      <div className="flex flex-wrap gap-3 text-sm">
        {OFFSETS.map((hours) => (
          <label key={hours} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={offsets.includes(hours)}
              onChange={(event) =>
                setOffsets((current) => (event.target.checked ? [...current, hours] : current.filter((item) => item !== hours)))
              }
            />
            {hours}h before
          </label>
        ))}
      </div>
      {(
        [
          ["autoEmailScheduled", "Email client when scheduled"],
          ["autoEmailRescheduled", "Email client when rescheduled"],
          ["autoEmailCanceled", "Email client when canceled"],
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
      <label className="block text-sm">
        Client reminder hours before the visit
        <input
          className="mt-1 h-10 w-full rounded-lg border border-line px-3"
          type="number"
          min={0}
          value={form.clientReminderHours ?? ""}
          onChange={(event) => setForm((current) => ({ ...current, clientReminderHours: event.target.value ? Number(event.target.value) : null }))}
        />
      </label>
      <Button type="button" onClick={() => void save()}>
        Save appointment settings
      </Button>
      {message ? <p className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
