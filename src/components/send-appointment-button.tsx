"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function SendAppointmentButton({ visitId }: { visitId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          void fetch(`/api/visits/${visitId}/confirm`, { method: "POST" }).then(async (response) => {
            const body = (await response.json()) as { ok?: boolean; error?: string };
            setMessage(body.ok ? "Appointment email sent." : body.error ?? "The appointment email could not be sent.");
          });
        }}
      >
        Send appointment confirmation
      </Button>
      {message ? <span className="text-xs text-stone-600">{message}</span> : null}
    </span>
  );
}
