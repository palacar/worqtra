"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function JobCheckInSettings({ requireClockInBeforeJobCheckIn }: { requireClockInBeforeJobCheckIn: boolean }) {
  const [required, setRequired] = useState(requireClockInBeforeJobCheckIn);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Require clock-in before job check-in</h2>
      <p className="text-sm text-stone-600">
        When this is on, a technician must clock into General shift before checking into a job. When it is off, they can check in without clocking in first.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={required} onChange={(event) => setRequired(event.target.checked)} />
        Require clock-in before job check-in
      </label>
      <Button
        type="button"
        onClick={() => {
          void fetch("/api/settings/job-checkin", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ requireClockInBeforeJobCheckIn: required }),
          }).then((response) => setMessage(response.ok ? "Job check-in setting saved." : "The setting could not be saved."));
        }}
      >
        Save job check-in setting
      </Button>
      {message ? <p className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
