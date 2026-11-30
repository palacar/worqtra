import Stripe from "stripe";
import { PLANS, seatQuantity, type PlanId } from "@/lib/plans";
import { AuthError } from "@/lib/guards";

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function stripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

function periodEndOf(subscription: Stripe.Subscription) {
  const value = (subscription as Stripe.Subscription & { current_period_end?: number }).current_period_end;
  return typeof value === "number" ? new Date(value * 1000) : null;
}

function priceItems(plan: PlanId, activeUsers: number) {
  const spec = PLANS[plan];
  const base = process.env[spec.envBase];
  if (!base) throw new AuthError(`Stripe is configured, but ${spec.envBase} is not set.`);
  const items: { price: string; quantity?: number }[] = [{ price: base }];
  const seats = seatQuantity(plan, activeUsers);
  const seatPrice = process.env[spec.envSeat];
  if (seats > 0) {
    if (!seatPrice) throw new AuthError(`Stripe is configured, but ${spec.envSeat} is not set.`);
    items.push({ price: seatPrice, quantity: seats });
  }
  return items;
}

export async function activateStripeSubscription(input: {
  companyId: string;
  name: string;
  email: string;
  plan: PlanId;
  activeUsers: number;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}) {
  const stripe = stripeClient();
  if (!stripe) return { mode: "stub" as const };
  const items = priceItems(input.plan, input.activeUsers);
  let customerId = input.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      name: input.name,
      email: input.email,
      metadata: { companyId: input.companyId },
    });
    customerId = customer.id;
  }
  if (!input.stripeSubscriptionId) {
    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items,
      metadata: { companyId: input.companyId },
    });
    return {
      mode: "stripe" as const,
      customerId,
      subscriptionId: subscription.id,
      periodEnd: periodEndOf(subscription),
      status: subscription.status,
    };
  }
  const existing = await stripe.subscriptions.retrieve(input.stripeSubscriptionId);
  const updates: Stripe.SubscriptionUpdateParams.Item[] = [];
  existing.items.data.forEach((item, index) => {
    const wanted = items[index];
    if (!wanted) updates.push({ id: item.id, deleted: true });
    else updates.push({ id: item.id, price: wanted.price, quantity: wanted.quantity });
  });
  for (let index = existing.items.data.length; index < items.length; index += 1) {
    updates.push({ price: items[index].price, quantity: items[index].quantity });
  }
  const subscription = await stripe.subscriptions.update(input.stripeSubscriptionId, {
    items: updates,
    metadata: { companyId: input.companyId },
    proration_behavior: "create_prorations",
  });
  return {
    mode: "stripe" as const,
    customerId,
    subscriptionId: subscription.id,
    periodEnd: periodEndOf(subscription),
    status: subscription.status,
  };
}

export function mapStripeStatus(status: Stripe.Subscription.Status | string) {
  if (status === "active") return "ACTIVE" as const;
  if (status === "trialing") return "TRIALING" as const;
  if (status === "past_due" || status === "unpaid" || status === "paused") return "PAST_DUE" as const;
  if (status === "canceled" || status === "incomplete_expired") return "CANCELED" as const;
  if (status === "incomplete") return "INCOMPLETE" as const;
  return "PAST_DUE" as const;
}

export async function createInvoiceCheckout(input: {
  invoiceId: string;
  companyId: string;
  number: string;
  companyName: string;
  amountCents: number;
  token: string;
  email: string;
  baseUrl: string;
}) {
  const stripe = stripeClient();
  if (!stripe) return null;
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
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
    success_url: `${input.baseUrl}/p/i/${input.token}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.baseUrl}/p/i/${input.token}?checkout=cancel`,
    metadata: { invoiceId: input.invoiceId, companyId: input.companyId },
  });
  return session.url;
}

export async function readPaidCheckout(sessionId: string) {
  const stripe = stripeClient();
  if (!stripe) return null;
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid") return null;
  const invoiceId = session.metadata?.invoiceId;
  if (!invoiceId) return null;
  return { invoiceId, amountCents: session.amount_total ?? 0, reference: session.id };
}
