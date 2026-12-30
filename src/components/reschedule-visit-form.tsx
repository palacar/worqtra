"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { rescheduleVisitAction } from "@/server/actions";

export function RescheduleVisitForm({
  visitId,
  date,
  start,
  end,
  technicianId,
}: {
  visitId: string;
  date: string;
  start: string;
  end: string;
  technicianId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return (
      <Button type="button" variant="ghost" onClick={() => setOpen(true)}>
        Reschedule
      </Button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void rescheduleVisitAction(visitId, {
          date: String(data.get("date") || ""),
          start: String(data.get("start") || ""),
          end: String(data.get("end") || ""),
          technicianId,
        }).then((result) => {
          if (!result.ok) setError(result.error);
          else setOpen(false);
        });
      }}
    >
      <input name="date" type="date" defaultValue={date} className="h-9 rounded-md border border-line px-2" required />
      <input name="start" type="time" defaultValue={start} className="h-9 rounded-md border border-line px-2" required />
      <input name="end" type="time" defaultValue={end} className="h-9 rounded-md border border-line px-2" required />
      <Button type="submit">Save time</Button>
      {error ? <span className="text-xs text-red-700">{error}</span> : null}
    </form>
  );
}
