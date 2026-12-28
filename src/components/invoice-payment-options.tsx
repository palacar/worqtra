"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cardCheckoutAllowed, cashAppUrl, venmoUrl, type CompanyPaymentMethods } from "@/lib/payment-methods";

export function InvoicePaymentOptions({
  company,
  invoiceId,
  token,
  portalToken,
  unpaid,
  staffPreview = false,
  allowCardPayments = true,
}: {
  company: CompanyPaymentMethods & { name: string };
  invoiceId: string;
  token?: string;
  portalToken?: string;
  unpaid: boolean;
  staffPreview?: boolean;
  allowCardPayments?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const ready = cardCheckoutAllowed(company, allowCardPayments);
  const hasMethods = Boolean(
    company.acceptCash !== false ||
      company.acceptCheck !== false ||
      company.paypalLink ||
      company.venmoHandle ||
      company.cashAppTag ||
      company.zelleInfo ||
      company.paymentInstructions ||
      ready,
  );
  if (!unpaid && !staffPreview) return null;
  if (!hasMethods) {
    return staffPreview ? (
      <p className="text-sm text-stone-500">No client payment methods are configured yet.</p>
    ) : (
      <section className="rounded-2xl border border-line bg-paper p-5">
        <h2 className="font-serif text-2xl">Pay this invoice</h2>
        <p className="mt-2 text-sm">Contact {company.name} for payment options.</p>
      </section>
    );
  }

  async function payNow() {
    setError(null);
    const response = await fetch(`/api/portal/invoices/${invoiceId}/pay`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, portalToken }),
    });
    const body = (await response.json()) as { ok?: boolean; url?: string; error?: string };
    if (!body.ok || !body.url) setError(body.error ?? "Checkout could not be started.");
    else window.location.href = body.url;
  }

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-paper p-5">
      <h2 className="font-serif text-2xl">{staffPreview ? "Client Payment Options" : "Pay this invoice"}</h2>
      {ready && !staffPreview ? (
        <Button type="button" onClick={() => void payNow()}>
          Pay Now (Card / ACH)
        </Button>
      ) : null}
      {ready && staffPreview ? <p className="text-sm">Card / ACH checkout is ready for this company.</p> : null}
      {!allowCardPayments && staffPreview ? <p className="text-sm text-stone-600">Card payments are turned off for this invoice.</p> : null}
      {company.acceptCash !== false ? <p className="text-sm">Cash accepted</p> : null}
      {company.acceptCheck !== false ? (
        <p className="text-sm">{company.checkPayableTo ? `Check: Make checks payable to ${company.checkPayableTo}` : "Check accepted"}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {company.paypalLink ? (
          <a className="rounded-lg border border-line px-3 py-2 text-sm text-copper" href={company.paypalLink} target="_blank" rel="noreferrer">
            PayPal
          </a>
        ) : null}
        {company.venmoHandle ? (
          <a className="rounded-lg border border-line px-3 py-2 text-sm text-copper" href={venmoUrl(company.venmoHandle)} target="_blank" rel="noreferrer">
            Venmo
          </a>
        ) : null}
        {company.cashAppTag ? (
          <a className="rounded-lg border border-line px-3 py-2 text-sm text-copper" href={cashAppUrl(company.cashAppTag)} target="_blank" rel="noreferrer">
            Cash App
          </a>
        ) : null}
      </div>
      {company.zelleInfo ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Zelle: {company.zelleInfo}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(company.zelleInfo || "");
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy Zelle"}
          </Button>
        </div>
      ) : null}
      {company.paymentInstructions ? <p className="text-sm text-stone-600">{company.paymentInstructions}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
