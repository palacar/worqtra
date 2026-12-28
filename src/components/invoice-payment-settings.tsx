"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const STATUS_LABEL: Record<string, string> = {
  NOT_CONNECTED: "Not connected",
  PENDING: "Onboarding in progress",
  CONNECTED: "Connected & ready",
};

export function InvoicePaymentSettings({
  company,
  stripeConfigured,
}: {
  company: {
    paypalLink: string | null;
    venmoHandle: string | null;
    cashAppTag: string | null;
    zelleInfo: string | null;
    paymentInstructions: string | null;
    stripeConnectStatus: string;
    stripeConnectChargesEnabled: boolean;
    acceptCash: boolean;
    acceptCheck: boolean;
    checkPayableTo: string | null;
  };
  stripeConfigured: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const status = company.stripeConnectChargesEnabled ? "CONNECTED" : company.stripeConnectStatus;

  async function save(form: HTMLFormElement) {
    setError(null);
    const data = new FormData(form);
    const response = await fetch("/api/settings/payments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        paypalLink: String(data.get("paypalLink") ?? ""),
        venmoHandle: String(data.get("venmoHandle") ?? ""),
        cashAppTag: String(data.get("cashAppTag") ?? ""),
        zelleInfo: String(data.get("zelleInfo") ?? ""),
        paymentInstructions: String(data.get("paymentInstructions") ?? ""),
        acceptCash: data.get("acceptCash") === "on",
        acceptCheck: data.get("acceptCheck") === "on",
        checkPayableTo: String(data.get("checkPayableTo") ?? ""),
      }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    if (!body.ok) setError(body.error ?? "Payment methods could not be saved.");
    else window.location.reload();
  }

  async function connect() {
    setError(null);
    setNotice(null);
    const response = await fetch("/api/settings/stripe-connect/onboard", { method: "POST" });
    const body = (await response.json()) as { ok?: boolean; url?: string | null; notice?: string | null; error?: string };
    if (body.notice) setNotice(body.notice);
    else if (body.url) window.location.href = body.url;
    else setError(body.error ?? "Stripe onboarding could not be started.");
  }

  async function refresh(action?: "disconnect") {
    setError(null);
    const response = await fetch("/api/settings/stripe-connect/status", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    if (!body.ok) setError(body.error ?? "Stripe status could not be refreshed.");
    else window.location.reload();
  }

  return (
    <div className="space-y-6">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save(event.currentTarget);
        }}
      >
        <h2 className="font-serif text-2xl">Invoice Payment Methods</h2>
        <p className="text-sm text-stone-600">These details appear on invoices, PDFs, emails, and the client portal. Card and ACH checkout uses the company Stripe account.</p>
        <div>
          <Label htmlFor="paypalLink">PayPal</Label>
          <Input id="paypalLink" name="paypalLink" defaultValue={company.paypalLink ?? ""} placeholder="https://paypal.me/company or username" />
        </div>
        <div>
          <Label htmlFor="venmoHandle">Venmo</Label>
          <Input id="venmoHandle" name="venmoHandle" defaultValue={company.venmoHandle ? `@${company.venmoHandle}` : ""} placeholder="@company-name" />
        </div>
        <div>
          <Label htmlFor="cashAppTag">Cash App</Label>
          <Input id="cashAppTag" name="cashAppTag" defaultValue={company.cashAppTag ?? ""} placeholder="$CompanyName" />
        </div>
        <div>
          <Label htmlFor="zelleInfo">Zelle</Label>
          <Input id="zelleInfo" name="zelleInfo" defaultValue={company.zelleInfo ?? ""} placeholder="Email or phone number" />
        </div>
        <div>
          <Label htmlFor="paymentInstructions">Payment instructions</Label>
          <Textarea id="paymentInstructions" name="paymentInstructions" defaultValue={company.paymentInstructions ?? ""} placeholder="Include invoice # in memo" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="acceptCash" defaultChecked={company.acceptCash} />
          Accept Cash
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="acceptCheck" defaultChecked={company.acceptCheck} />
          Accept Check
        </label>
        <div>
          <Label htmlFor="checkPayableTo">Make checks payable to / mailing address</Label>
          <Textarea id="checkPayableTo" name="checkPayableTo" defaultValue={company.checkPayableTo ?? ""} placeholder="Line Remodeling LLC, 418 W 6th St, Austin, TX 78701" />
        </div>
        <Button>Save payment methods</Button>
      </form>
      <div className="space-y-3 border-t border-line pt-4">
        <h3 className="font-serif text-xl">Accept Cards & ACH</h3>
        <p className="text-sm">
          Status: <span className="font-medium">{STATUS_LABEL[status] ?? status}</span>
        </p>
        {!stripeConfigured ? (
          <p className="text-sm text-stone-600">Online card & ACH checkout will be available as soon as platform payments are enabled.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void connect()}>
              {status === "NOT_CONNECTED" ? "Connect Stripe" : status === "PENDING" ? "Continue setup" : "Update Stripe"}
            </Button>
            <Button type="button" variant="outline" onClick={() => void refresh()}>
              Refresh status
            </Button>
            {status !== "NOT_CONNECTED" ? (
              <Button type="button" variant="outline" onClick={() => void refresh("disconnect")}>
                Disconnect
              </Button>
            ) : null}
          </div>
        )}
      </div>
      {notice ? <p className="text-sm text-stone-600">{notice}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
