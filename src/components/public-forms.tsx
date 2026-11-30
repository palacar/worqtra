"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { publicDecisionAction, publicPayAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function PublicDecision({ token, expired }: { token: string; expired: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function decide(decision: "APPROVED" | "DECLINED") {
    setPending(true);
    const result = await publicDecisionAction(token, decision, name, note);
    setPending(false);
    if (!result.ok) setError(result.error);
    else router.refresh();
  }

  if (expired) {
    return <p className="text-sm text-amber-900">This estimate has expired. Contact the company for a new one.</p>;
  }

  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor="name">Your name</Label>
        <Input id="name" value={name} onChange={(event) => setName(event.target.value)} />
      </div>
      <div>
        <Label htmlFor="note">Note</Label>
        <Textarea id="note" value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pending} onClick={() => decide("APPROVED")}>
          Approve estimate
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => decide("DECLINED")}>
          Decline
        </Button>
      </div>
    </div>
  );
}

export function PublicPay({ token, balanceCents, stripe }: { token: string; balanceCents: number; stripe: boolean }) {
  const router = useRouter();
  const [amount, setAmount] = useState((balanceCents / 100).toFixed(2));
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await publicPayAction(token, Math.round(Number(amount) * 100), name);
    if (result && !result.ok) {
      setError(result.error);
      setPending(false);
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <Label htmlFor="payer">Name on the payment</Label>
        <Input id="payer" value={name} onChange={(event) => setName(event.target.value)} required />
      </div>
      <div>
        <Label htmlFor="pay-amount">Amount</Label>
        <Input id="pay-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required />
      </div>
      <p className="text-xs text-stone-500">
        {stripe
          ? "Card payments open Stripe Checkout."
          : "Card payments are simulated in this demo. Nothing is charged."}
      </p>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Working…" : stripe ? "Pay with card" : "Pay now"}
      </Button>
    </form>
  );
}
