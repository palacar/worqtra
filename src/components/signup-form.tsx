"use client";

import { useState } from "react";
import { signupAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectClass = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm";

export function SignupForm() {
  const [plan, setPlan] = useState("STARTER");
  const [promoCode, setPromoCode] = useState("");
  const [promoMessage, setPromoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function checkPromo(nextPlan = plan, nextCode = promoCode) {
    if (!nextCode.trim()) {
      setPromoMessage(null);
      return;
    }
    const response = await fetch(`/api/promo?code=${encodeURIComponent(nextCode)}&plan=${nextPlan}`);
    const body = (await response.json()) as { ok: boolean; description?: string; error?: string };
    setPromoMessage(body.ok ? body.description ?? "Promo applied." : body.error ?? "That promo code is not valid.");
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setPending(true);
        setError(null);
        void signupAction({
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          plan,
          adminName: String(data.get("adminName") ?? ""),
          adminEmail: String(data.get("adminEmail") ?? ""),
          adminPassword: String(data.get("adminPassword") ?? ""),
          phone: String(data.get("phone") ?? ""),
          city: String(data.get("city") ?? ""),
          state: String(data.get("state") ?? ""),
          promoCode,
        }).then((result) => {
          if (result && !result.ok) {
            setError(result.error);
            setPending(false);
          }
        });
      }}
    >
      <div>
        <Label htmlFor="name">Company name</Label>
        <Input id="name" name="name" required />
      </div>
      <div>
        <Label htmlFor="email">Company email</Label>
        <Input id="email" name="email" type="email" required />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="city">City</Label>
          <Input id="city" name="city" />
        </div>
        <div>
          <Label htmlFor="state">State</Label>
          <Input id="state" name="state" />
        </div>
      </div>
      <div>
        <Label htmlFor="plan">Plan</Label>
        <select
          id="plan"
          className={selectClass}
          value={plan}
          onChange={(event) => {
            setPlan(event.target.value);
            void checkPromo(event.target.value, promoCode);
          }}
        >
          <option value="STARTER">Starter · $49.99 · up to 5</option>
          <option value="GROWTH">Growth · $89.99 · up to 10</option>
          <option value="BUSINESS">Business · $124.99 · up to 20</option>
        </select>
      </div>
      <div>
        <Label htmlFor="promoCode">Promo / Access Code</Label>
        <Input
          id="promoCode"
          value={promoCode}
          onChange={(event) => setPromoCode(event.target.value)}
          onBlur={() => void checkPromo()}
          placeholder="Optional"
        />
        {promoMessage ? <p className="mt-1 text-sm text-stone-600">{promoMessage}</p> : null}
      </div>
      <div>
        <Label htmlFor="adminName">Admin name</Label>
        <Input id="adminName" name="adminName" required />
      </div>
      <div>
        <Label htmlFor="adminEmail">Admin email</Label>
        <Input id="adminEmail" name="adminEmail" type="email" required />
      </div>
      <div>
        <Label htmlFor="adminPassword">Password</Label>
        <Input id="adminPassword" name="adminPassword" type="password" required />
      </div>
      <div>
        <Label htmlFor="phone">Phone</Label>
        <Input id="phone" name="phone" />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button className="w-full" disabled={pending}>
        {pending ? "Creating workspace…" : "Create workspace"}
      </Button>
    </form>
  );
}
