"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createPromoCodeAction, revokePromoCodeAction, revokePromoDiscountsAction, updatePromoCodeAction } from "@/server/actions";
import { promoShareUrl } from "@/lib/promo-share";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm";

type PromoDraft = {
  id: string;
  code: string;
  discountType: "PERCENT" | "FIXED" | "FREE";
  percentOff: number;
  amountOffCents: number | null;
  appliesToPlan: "STARTER" | "GROWTH" | "BUSINESS" | null;
  durationType: "FIRST_MONTH" | "REPEATING" | "FOREVER";
  durationMonths: number | null;
  maxRedemptions: number | null;
  expiresAt: Date | string | null;
};

export function PromoCodeForm({ promo }: { promo?: PromoDraft }) {
  const router = useRouter();
  const [discountType, setDiscountType] = useState(promo?.discountType ?? "PERCENT");
  const [durationMode, setDurationMode] = useState(promo?.durationType === "FOREVER" ? "FOREVER" : "MONTHS");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const monthsDefault = promo?.durationType === "FIRST_MONTH" ? 1 : promo?.durationMonths ?? 12;

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const max = String(data.get("maxRedemptions") ?? "").trim();
        const months = Number(String(data.get("durationMonths") ?? "").trim() || monthsDefault);
        const dollars = Number(String(data.get("amountOff") ?? "").trim() || 0);
        const plan = String(data.get("appliesToPlan") ?? "");
        const payload = {
          code: String(data.get("code") ?? ""),
          discountType,
          percentOff: discountType === "PERCENT" ? Number(data.get("percentOff") ?? 0) : discountType === "FREE" ? 100 : 0,
          amountOffCents: discountType === "FIXED" ? Math.round(dollars * 100) : null,
          appliesToPlan: plan === "STARTER" || plan === "GROWTH" || plan === "BUSINESS" ? plan : null,
          durationType: durationMode === "FOREVER" ? "FOREVER" : "REPEATING",
          durationMonths: durationMode === "FOREVER" ? null : months,
          maxRedemptions: max ? Number(max) : null,
          expiresAt: String(data.get("expiresAt") ?? "") || null,
        };
        setPending(true);
        setError(null);
        const work = promo ? updatePromoCodeAction(promo.id, payload) : createPromoCodeAction(payload);
        void work.then((result) => {
          setPending(false);
          if (!result.ok) setError(result.error);
          else {
            if (!promo) event.currentTarget.reset();
            router.refresh();
          }
        });
      }}
    >
      <div>
        <Label htmlFor={promo ? `code-${promo.id}` : "code"}>Code</Label>
        <Input id={promo ? `code-${promo.id}` : "code"} name="code" placeholder="FOUNDERS" defaultValue={promo?.code} required />
      </div>
      <div>
        <Label htmlFor={promo ? `plan-${promo.id}` : "appliesToPlan"}>Applies to plan</Label>
        <select
          id={promo ? `plan-${promo.id}` : "appliesToPlan"}
          name="appliesToPlan"
          className={selectClass}
          defaultValue={promo?.appliesToPlan ?? ""}
        >
          <option value="">Any plan</option>
          <option value="STARTER">Starter ($49.99)</option>
          <option value="GROWTH">Growth ($89.99)</option>
          <option value="BUSINESS">Business ($124.99)</option>
        </select>
      </div>
      <div>
        <Label htmlFor={promo ? `discount-${promo.id}` : "discountType"}>Discount type</Label>
        <select
          id={promo ? `discount-${promo.id}` : "discountType"}
          className={selectClass}
          value={discountType}
          onChange={(event) => setDiscountType(event.target.value as "PERCENT" | "FIXED" | "FREE")}
        >
          <option value="PERCENT">Percent off</option>
          <option value="FIXED">Fixed $ off per month</option>
          <option value="FREE">Free ($0)</option>
        </select>
      </div>
      {discountType === "PERCENT" ? (
        <div>
          <Label htmlFor={promo ? `percent-${promo.id}` : "percentOff"}>Percent off</Label>
          <Input id={promo ? `percent-${promo.id}` : "percentOff"} name="percentOff" type="number" min={1} max={100} defaultValue={promo?.percentOff || 100} required />
        </div>
      ) : null}
      {discountType === "FIXED" ? (
        <div>
          <Label htmlFor={promo ? `amount-${promo.id}` : "amountOff"}>Dollars off per month</Label>
          <Input
            id={promo ? `amount-${promo.id}` : "amountOff"}
            name="amountOff"
            type="number"
            min={0.01}
            step="0.01"
            defaultValue={promo?.amountOffCents ? (promo.amountOffCents / 100).toFixed(2) : "10.00"}
            required
          />
        </div>
      ) : null}
      <div>
        <Label htmlFor={promo ? `duration-${promo.id}` : "durationMode"}>Duration</Label>
        <select
          id={promo ? `duration-${promo.id}` : "durationMode"}
          className={selectClass}
          value={durationMode}
          onChange={(event) => setDurationMode(event.target.value)}
        >
          <option value="MONTHS">Number of months</option>
          <option value="FOREVER">Forever</option>
        </select>
      </div>
      {durationMode === "MONTHS" ? (
        <div>
          <Label htmlFor={promo ? `months-${promo.id}` : "durationMonths"}>Months</Label>
          <Input id={promo ? `months-${promo.id}` : "durationMonths"} name="durationMonths" type="number" min={1} max={60} defaultValue={monthsDefault} />
        </div>
      ) : null}
      <div>
        <Label htmlFor={promo ? `max-${promo.id}` : "maxRedemptions"}>Max redemptions</Label>
        <Input id={promo ? `max-${promo.id}` : "maxRedemptions"} name="maxRedemptions" type="number" min={1} placeholder="Optional" defaultValue={promo?.maxRedemptions ?? ""} />
      </div>
      <div>
        <Label htmlFor={promo ? `expires-${promo.id}` : "expiresAt"}>Expires</Label>
        <Input
          id={promo ? `expires-${promo.id}` : "expiresAt"}
          name="expiresAt"
          type="date"
          defaultValue={promo?.expiresAt ? new Date(promo.expiresAt).toISOString().slice(0, 10) : ""}
        />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button disabled={pending}>{pending ? "Saving…" : promo ? "Save promo code" : "Create promo code"}</Button>
    </form>
  );
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

export function PromoShareActions({ code, active }: { code: string; active: boolean }) {
  const [toast, setToast] = useState<string | null>(null);
  const link = promoShareUrl(code);

  function flash(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2000);
  }

  return (
    <div className="mt-3 space-y-2">
      <p className="break-all text-xs text-stone-600">{link}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!active}
          onClick={() => {
            void copyText(link).then(() => flash("Link copied"));
          }}
        >
          Copy link
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!active}
          onClick={() => {
            if (typeof navigator.share === "function") {
              void navigator.share({ title: `Worqtra promo ${code}`, url: link }).catch(() => {
                void copyText(link).then(() => flash("Link copied"));
              });
              return;
            }
            void copyText(link).then(() => flash("Link copied"));
          }}
        >
          Share
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!active}
          onClick={() => {
            void copyText(code).then(() => flash("Code copied"));
          }}
        >
          Copy code
        </Button>
      </div>
      {toast ? <p className="text-xs text-moss">{toast}</p> : null}
    </div>
  );
}

export function PromoCodeActions({
  promo,
  revoked,
  editable,
}: {
  promo: PromoDraft;
  revoked: boolean;
  editable: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState(false);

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
      {editable && !revoked ? (
        <Button size="sm" variant="outline" onClick={() => setEditing((value) => !value)}>
          {editing ? "Close" : "Edit"}
        </Button>
      ) : null}
      {!revoked ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void run(() => revokePromoCodeAction(promo.id))}>
          Revoke Code
        </Button>
      ) : null}
      <Button size="sm" variant="outline" disabled={pending} onClick={() => void run(() => revokePromoDiscountsAction(promo.id))}>
        Revoke Discount
      </Button>
      {editing ? (
        <div className="mt-2 w-full rounded-xl border border-line p-3">
          <PromoCodeForm promo={promo} />
        </div>
      ) : null}
      {error ? <p className="w-full text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
