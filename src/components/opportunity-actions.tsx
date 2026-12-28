"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function OpportunityActions({ id }: { id: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(path: "accept" | "decline") {
    setPending(true);
    setError(null);
    const response = await fetch(`/api/opportunities/${id}/${path}`, { method: "POST" });
    const body = (await response.json()) as { ok?: boolean; error?: string; jobId?: string };
    setPending(false);
    if (!response.ok || !body.ok) {
      setError(body.error ?? "This work order is no longer available");
      return;
    }
    window.location.href = path === "accept" && body.jobId ? `/opportunities/${id}` : "/opportunities";
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => void run("accept")}>
          Accept
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => void run("decline")}>
          Decline
        </Button>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
