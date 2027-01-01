"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PAYMENT_TERMS } from "@/lib/payment-terms";

export function PaymentTermsSettings({ value }: { value: string }) {
  const [terms, setTerms] = useState(value || "NET_30");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Default payment terms</h2>
      <p className="text-sm text-stone-600">New invoices use this unless a client has its own terms.</p>
      <select className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm" value={terms} onChange={(event) => setTerms(event.target.value)}>
        {PAYMENT_TERMS.filter((item) => item.value !== "CUSTOM").map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      <Button
        type="button"
        onClick={() => {
          void fetch("/api/settings/payment-terms", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ defaultPaymentTerms: terms }),
          }).then((response) => setMessage(response.ok ? "Payment terms saved." : "Payment terms could not be saved."));
        }}
      >
        Save payment terms
      </Button>
      {message ? <p className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
