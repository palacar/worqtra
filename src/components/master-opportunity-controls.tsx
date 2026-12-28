"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function MasterOpportunityControls({
  id,
  vendors,
}: {
  id: string;
  vendors: { id: string; name: string }[];
}) {
  const [reason, setReason] = useState("");
  const [companyId, setCompanyId] = useState(vendors[0]?.id ?? "");
  const [minutes, setMinutes] = useState(60);
  const [error, setError] = useState<string | null>(null);

  async function post(path: string, body: unknown) {
    setError(null);
    const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const result = (await response.json()) as { ok?: boolean; error?: string };
    if (!result.ok) setError(result.error ?? "The work order could not be updated.");
    else window.location.reload();
  }

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-paper p-5">
      <h2 className="font-serif text-2xl">Cancel or reassign</h2>
      <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Cancel reason" />
      <Button type="button" variant="outline" onClick={() => void post(`/api/master/opportunities/${id}/cancel`, { reason })}>
        Cancel work order
      </Button>
      <select value={companyId} onChange={(event) => setCompanyId(event.target.value)} className="h-10 w-full rounded-lg border border-line px-3 text-sm">
        {vendors.map((vendor) => (
          <option key={vendor.id} value={vendor.id}>
            {vendor.name}
          </option>
        ))}
      </select>
      <Button type="button" onClick={() => void post(`/api/master/opportunities/${id}/reassign`, { mode: "DIRECT", companyId })}>
        Assign directly
      </Button>
      <Input type="number" min={1} value={minutes} onChange={(event) => setMinutes(Number(event.target.value) || 1)} />
      <Button type="button" variant="outline" onClick={() => void post(`/api/master/opportunities/${id}/reassign`, { mode: "BROADCAST", acceptWindowMinutes: minutes })}>
        Re-broadcast with fresh timer
      </Button>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
