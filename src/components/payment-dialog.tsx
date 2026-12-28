"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { recordPaymentAction } from "@/server/actions";

type PayMethod = "CASH" | "CHECK" | "ZELLE" | "VENMO" | "CASH_APP" | "PAYPAL" | "CARD" | "OTHER";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PaymentDialog({
  invoiceId,
  balanceCents,
  today,
  label = "Record payment",
}: {
  invoiceId: string;
  balanceCents: number;
  today: string;
  label?: string;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState((balanceCents / 100).toFixed(2));
  const [method, setMethod] = useState<PayMethod>("CHECK");
  const [receivedAt, setReceivedAt] = useState(today);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await recordPaymentAction(invoiceId, {
      amountCents: Math.round(Number(amount) * 100),
      method,
      receivedAt,
      reference,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    router.refresh();
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a payment</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <Label htmlFor="amount">Amount</Label>
            <Input id="amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="method">Method</Label>
            <select id="method" className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm" value={method} onChange={(event) => setMethod(event.target.value as PayMethod)}>
              <option value="CASH">Cash</option>
              <option value="CHECK">Check</option>
              <option value="ZELLE">Zelle</option>
              <option value="VENMO">Venmo</option>
              <option value="CASH_APP">Cash App</option>
              <option value="PAYPAL">PayPal</option>
              <option value="CARD">Card / ACH</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <Label htmlFor="received">Date received</Label>
            <Input id="received" type="date" value={receivedAt} onChange={(event) => setReceivedAt(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="reference">Reference / Check #</Label>
            <Input id="reference" value={reference} onChange={(event) => setReference(event.target.value)} />
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save payment"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
