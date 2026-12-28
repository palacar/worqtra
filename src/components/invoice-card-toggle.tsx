"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setInvoiceCardPaymentsAction } from "@/server/actions";

export function InvoiceCardToggle({ invoiceId, allowCardPayments }: { invoiceId: string; allowCardPayments: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        className="mt-1"
        checked={allowCardPayments}
        disabled={pending}
        onChange={(event) => {
          setPending(true);
          setError(null);
          void setInvoiceCardPaymentsAction(invoiceId, event.target.checked).then((result) => {
            setPending(false);
            if (!result.ok) setError(result.error);
            else router.refresh();
          });
        }}
      />
      <span>
        Allow card payments on this invoice
        {error ? <span className="mt-1 block text-red-700">{error}</span> : null}
      </span>
    </label>
  );
}
