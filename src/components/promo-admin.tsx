"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createPromoCodeAction, revokePromoCodeAction, revokePromoDiscountsAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm";

export function PromoCodeForm() {
  const router = useRouter();
  const [durationType, setDurationType] = useState("FOREVER");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const max = String(data.get("maxRedemptions") ?? "").trim();
        const months = String(data.get("durationMonths") ?? "").trim();
        setPending(true);
        setError(null);
        void createPromoCodeAction({
          code: String(data.get("code") ?? ""),
          percentOff: Number(data.get("percentOff") ?? 0),
          durationType,
          durationMonths: durationType === "REPEATING" ? Number(months) : null,
          maxRedemptions: max ? Number(max) : null,
          expiresAt: String(data.get("expiresAt") ?? "") || null,
        }).then((result) => {
          setPending(false);
          if (!result.ok) setError(result.error);
          else {
            event.currentTarget.reset();
            router.refresh();
          }
        });
      }}
    >
      <div>
        <Label htmlFor="code">Code</Label>
        <Input id="code" name="code" placeholder="FOUNDERS" required />
      </div>
      <div>
        <Label htmlFor="percentOff">Percent off</Label>
        <Input id="percentOff" name="percentOff" type="number" min={1} max={100} defaultValue={100} required />
      </div>
      <div>
        <Label htmlFor="durationType">Duration</Label>
        <select id="durationType" className={selectClass} value={durationType} onChange={(event) => setDurationType(event.target.value)}>
          <option value="FIRST_MONTH">First month</option>
          <option value="REPEATING">Repeating months</option>
          <option value="FOREVER">Forever</option>
        </select>
      </div>
      {durationType === "REPEATING" ? (
        <div>
          <Label htmlFor="durationMonths">Months</Label>
          <Input id="durationMonths" name="durationMonths" type="number" min={1} max={36} defaultValue={3} />
        </div>
      ) : null}
      <div>
        <Label htmlFor="maxRedemptions">Max redemptions</Label>
        <Input id="maxRedemptions" name="maxRedemptions" type="number" min={1} placeholder="Optional" />
      </div>
      <div>
        <Label htmlFor="expiresAt">Expires</Label>
        <Input id="expiresAt" name="expiresAt" type="date" />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button disabled={pending}>{pending ? "Saving…" : "Create promo code"}</Button>
    </form>
  );
}

export function PromoCodeActions({ id, revoked }: { id: string; revoked: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(work: () => Promise<{ ok: boolean; error?: string }>) {
    setPending(true);
    setError(null);
    const result = await work();
    setPending(false);
    if (!result.ok) setError(result.error ?? "Something went wrong.");
    else router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-2">
      {!revoked ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void run(() => revokePromoCodeAction(id))}>
          Revoke Code
        </Button>
      ) : null}
      <Button size="sm" variant="outline" disabled={pending} onClick={() => void run(() => revokePromoDiscountsAction(id))}>
        Revoke Discount
      </Button>
      {error ? <p className="w-full text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
