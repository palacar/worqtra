"use client";

import { useState } from "react";
import { setSupportTicketStatusAction } from "@/server/actions";
import { Button } from "@/components/ui/button";

export function SupportInboxActions({ id, status }: { id: string; status: "OPEN" | "RESOLVED" }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function setStatus(next: "OPEN" | "RESOLVED") {
    setPending(true);
    setError(null);
    const result = await setSupportTicketStatusAction(id, next);
    setPending(false);
    if (!result.ok) setError(result.error);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "OPEN" ? (
        <Button size="sm" disabled={pending} onClick={() => void setStatus("RESOLVED")}>
          Mark Resolved
        </Button>
      ) : (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void setStatus("OPEN")}>
          Reopen
        </Button>
      )}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
