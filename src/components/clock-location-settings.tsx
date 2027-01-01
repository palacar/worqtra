"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ClockLocationSettings({ requireClockLocation }: { requireClockLocation: boolean }) {
  const [required, setRequired] = useState(requireClockLocation);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Require location to clock in/out</h2>
      <p className="text-sm text-stone-600">When this is on, every clock-in and clock-out needs a GPS location. When it is off, a punch without location is saved and flagged.</p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={required} onChange={(event) => setRequired(event.target.checked)} />
        Require location to clock in/out
      </label>
      <Button
        type="button"
        onClick={() => {
          void fetch("/api/settings/clock-location", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ requireClockLocation: required }),
          }).then((response) => setMessage(response.ok ? "Timesheet location setting saved." : "The setting could not be saved."));
        }}
      >
        Save location setting
      </Button>
      {message ? <p className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
