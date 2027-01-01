"use client";

import { useEffect, useMemo, useState } from "react";
import { PLANS, type PlanId } from "@/lib/plans";
import { money } from "@/lib/format";
import { CARD_CHECKOUT_PENDING, signupQuote, type SignupQuote } from "@/lib/signup-quote";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PLAN_COPY: Record<PlanId, string> = {
  STARTER: "Up to 5 users. Clients never count as users.",
  GROWTH: "6–10 users. Clients never count as users.",
  BUSINESS: "11–20 users. Clients never count as users.",
};

export function SignupForm({
  initialPlan,
  initialPromo = "",
  stripeReady,
}: {
  initialPlan: PlanId;
  initialPromo?: string;
  stripeReady: Record<PlanId, boolean>;
}) {
  const [plan, setPlan] = useState<PlanId>(initialPlan);
  const [promoInput, setPromoInput] = useState(initialPromo);
  const [quote, setQuote] = useState<SignupQuote>(signupQuote(initialPlan));
  const [promoError, setPromoError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [applying, setApplying] = useState(false);

  const dueToday = quote.dueTodayCents;
  const checkoutReady = stripeReady[plan];
  const buttonLabel = useMemo(() => {
    if (pending) return dueToday === 0 ? "Creating workspace…" : "Starting checkout…";
    if (dueToday === 0) return "Create workspace ($0.00 due today)";
    return `Continue to checkout (${money(dueToday)})`;
  }, [dueToday, pending]);

  async function applyPromo(nextPlan = plan, nextCode = promoInput) {
    if (!nextCode.trim()) {
      setQuote(signupQuote(nextPlan));
      setPromoError(null);
      return;
    }
    setApplying(true);
    setPromoError(null);
    const response = await fetch(`/api/signup?plan=${nextPlan}&code=${encodeURIComponent(nextCode)}`);
    const body = (await response.json()) as SignupQuote & { ok: boolean; error?: string };
    setApplying(false);
    if (!body.ok) {
      setQuote(signupQuote(nextPlan));
      setPromoError(body.error ?? "That promo code is not valid.");
      return;
    }
    if (body.appliesToPlan) setPlan(body.appliesToPlan);
    setQuote(body);
  }

  useEffect(() => {
    if (initialPromo.trim()) void applyPromo(initialPlan, initialPromo);
    // Apply a promo link once when the signup page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPromo]);

  function choosePlan(next: PlanId) {
    if (quote.appliesToPlan && quote.appliesToPlan !== next) return;
    setPlan(next);
    if (quote.promo) void applyPromo(next, quote.promo.code);
    else setQuote(signupQuote(next));
  }

  return (
    <form
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (dueToday > 0 && !checkoutReady) {
          setError(CARD_CHECKOUT_PENDING);
          return;
        }
        setPending(true);
        setError(null);
        const workEmail = String(data.get("workEmail") ?? "");
        void fetch("/api/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: String(data.get("name") ?? ""),
            email: workEmail,
            plan,
            adminName: String(data.get("adminName") ?? ""),
            adminEmail: workEmail,
            adminPassword: String(data.get("adminPassword") ?? ""),
            promoCode: quote.promo?.code ?? "",
            acceptedLegal: data.get("acceptedLegal") === "on",
          }),
        })
          .then(async (response) => {
            const body = (await response.json()) as { ok: boolean; error?: string; redirect?: string; checkoutUrl?: string };
            if (!body.ok) {
              setError(body.error ?? "The workspace could not be created.");
              setPending(false);
              return;
            }
            window.location.href = body.checkoutUrl || body.redirect || "/dashboard";
          })
          .catch(() => {
            setError("The workspace could not be created.");
            setPending(false);
          });
      }}
    >
      <div className="space-y-5 rounded-2xl border border-line bg-paper p-5">
        <div>
          <p className="mb-3 text-sm font-medium">Choose a plan</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {(Object.keys(PLANS) as PlanId[]).map((id) => {
              const selected = plan === id;
              const locked = Boolean(quote.appliesToPlan && quote.appliesToPlan !== id);
              return (
                <button
                  key={id}
                  type="button"
                  data-plan={id}
                  aria-pressed={selected}
                  disabled={locked}
                  onClick={() => choosePlan(id)}
                  className={`rounded-xl border p-3 text-left ${selected ? "border-copper bg-copper-soft" : "border-line bg-white"} ${locked ? "cursor-not-allowed opacity-50" : ""}`}
                >
                  <span className="block font-serif text-lg">{PLANS[id].name}</span>
                  <span className="mt-1 block text-sm font-medium">{money(PLANS[id].baseCents)}/mo</span>
                  <span className="mt-1 block text-xs text-stone-600">{PLAN_COPY[id]}</span>
                  {locked && quote.appliesToPlan ? (
                    <span className="mt-1 block text-xs text-stone-600">This code applies to {PLANS[quote.appliesToPlan].name}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <Label htmlFor="name">Company name</Label>
          <Input id="name" name="name" required />
        </div>
        <div>
          <Label htmlFor="adminName">Your full name</Label>
          <Input id="adminName" name="adminName" required />
        </div>
        <div>
          <Label htmlFor="workEmail">Work email</Label>
          <Input id="workEmail" name="workEmail" type="email" required />
        </div>
        <div>
          <Label htmlFor="adminPassword">Password</Label>
          <Input id="adminPassword" name="adminPassword" type="password" minLength={10} required />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input id="acceptedLegal" name="acceptedLegal" type="checkbox" required className="mt-1" />
          <span>
            I agree to the{" "}
            <a className="text-copper" href="/terms" target="_blank" rel="noreferrer">Terms of Service</a>
            {" "}and{" "}
            <a className="text-copper" href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.
            The Data Processing Agreement is included.
          </span>
        </label>
        <div>
          <Label htmlFor="promoCode">Coupon / promo code</Label>
          <div className="flex gap-2">
            <Input
              id="promoCode"
              value={promoInput}
              onChange={(event) => setPromoInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void applyPromo();
                }
              }}
              placeholder="Optional"
            />
            <Button type="button" variant="outline" disabled={applying} onClick={() => void applyPromo()}>
              {applying ? "Checking…" : "Apply"}
            </Button>
          </div>
          {quote.promo ? (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-moss">
              <span className="rounded-full bg-moss-soft px-2 py-0.5 text-xs font-medium">{quote.promo.code} applied</span>
              <span>{quote.promo.description}</span>
              <button
                type="button"
                className="text-copper"
                onClick={() => {
                  setPromoInput("");
                  setQuote(signupQuote(plan));
                  setPromoError(null);
                }}
              >
                Remove
              </button>
            </p>
          ) : null}
          {promoError ? <p className="mt-2 text-sm text-red-700">{promoError}</p> : null}
        </div>
      </div>

      <aside className="h-fit rounded-2xl border border-line bg-paper p-5">
        <h2 className="font-serif text-2xl">Order summary</h2>
        <p className="mt-3 text-sm">
          {quote.planName} · {money(quote.standardCents)}/mo
        </p>
        {quote.promo ? (
          <p className="mt-2 text-sm text-moss">
            {quote.promo.label}: -{money(quote.discountCents)}
          </p>
        ) : null}
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm text-stone-600">Total due today</p>
          <p className="font-serif text-3xl">{money(dueToday)}</p>
          {dueToday === 0 ? <p className="mt-1 text-sm text-moss">No credit card required</p> : null}
          <p className="mt-2 text-sm text-stone-600">
            {quote.promo && quote.promoMonths
              ? `${money(quote.dueTodayCents)}/mo for ${quote.promoMonths} month${quote.promoMonths === 1 ? "" : "s"}, then ${money(quote.afterPromoCents)}/mo`
              : `Then ${money(quote.recurringCents)}/mo`}
          </p>
        </div>
        {dueToday > 0 && !checkoutReady && !error ? <p className="mt-4 text-sm text-stone-600">{CARD_CHECKOUT_PENDING}</p> : null}
        {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
        <Button className="mt-5 w-full" disabled={pending}>
          {buttonLabel}
        </Button>
      </aside>
    </form>
  );
}
