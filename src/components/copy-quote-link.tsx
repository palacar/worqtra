"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyQuoteLink({ estimateId, label = "Copy link" }: { estimateId: string; label?: string }) {
  const [toast, setToast] = useState<string | null>(null);

  async function copy() {
    const response = await fetch(`/api/estimates/${estimateId}/link`, { method: "POST" });
    const body = (await response.json()) as { ok?: boolean; link?: string; error?: string };
    if (!body.ok || !body.link) {
      setToast(body.error ?? "The quote link could not be created.");
      return;
    }
    try {
      await navigator.clipboard.writeText(body.link);
    } catch {
      const area = document.createElement("textarea");
      area.value = body.link;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setToast("Link copied");
    window.setTimeout(() => setToast(null), 2000);
  }

  return (
    <span className="relative inline-flex">
      <Button type="button" variant="outline" onClick={() => void copy()}>
        {label}
      </Button>
      {toast ? <span className="absolute left-0 top-full z-20 mt-1 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-white">{toast}</span> : null}
    </span>
  );
}
