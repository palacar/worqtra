import type Stripe from "stripe";
import { stripeClient, stripeConfigured } from "@/lib/stripe";

export const CONNECT_UNAVAILABLE =
  "Online card & ACH checkout will be available as soon as platform payments are enabled.";

export function connectCheckoutRequest(input: {
  invoiceId: string;
  companyId: string;
  number: string;
  companyName: string;
  amountCents: number;
  feeCents: number;
  email?: string | null;
  successUrl: string;
  cancelUrl: string;
}): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    payment_method_types: ["card", "us_bank_account"],
    customer_email: input.email || undefined,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: input.amountCents,
          product_data: { name: `${input.number} · ${input.companyName}` },
        },
      },
    ],
    payment_intent_data: {
      application_fee_amount: input.feeCents,
      metadata: { invoiceId: input.invoiceId, companyId: input.companyId },
    },
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata: { invoiceId: input.invoiceId, companyId: input.companyId, connect: "1" },
  } as Stripe.Checkout.SessionCreateParams;
}

export async function createConnectAccount(company: { id: string; name: string; email: string }) {
  const stripe = stripeClient();
  if (!stripe) return null;
  return stripe.accounts.create({
    type: "express",
    email: company.email,
    business_profile: { name: company.name },
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    metadata: { companyId: company.id },
  });
}

export async function createConnectAccountLink(accountId: string, baseUrl: string) {
  const stripe = stripeClient();
  if (!stripe) return null;
  return stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${baseUrl}/settings?connect=refresh`,
    return_url: `${baseUrl}/api/settings/stripe-connect/callback`,
    type: "account_onboarding",
  });
}

export async function retrieveConnectAccount(accountId: string) {
  const stripe = stripeClient();
  if (!stripe) return null;
  return stripe.accounts.retrieve(accountId);
}

export async function createConnectInvoiceCheckout(
  accountId: string,
  params: Stripe.Checkout.SessionCreateParams,
) {
  const stripe = stripeClient();
  if (!stripe) return null;
  return stripe.checkout.sessions.create(params, { stripeAccount: accountId });
}

export function connectStatusFromAccount(account: { charges_enabled?: boolean | null; payouts_enabled?: boolean | null; details_submitted?: boolean | null }) {
  const charges = Boolean(account.charges_enabled);
  const payouts = Boolean(account.payouts_enabled);
  if (charges) return { status: "CONNECTED" as const, charges, payouts };
  if (account.details_submitted) return { status: "PENDING" as const, charges, payouts };
  return { status: "PENDING" as const, charges, payouts };
}

export { stripeConfigured };
