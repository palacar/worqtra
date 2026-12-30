import Stripe from "stripe";
import { PLANS, type PlanId } from "@/lib/plans";
import { AuthError } from "@/lib/guards";

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function stripePriceConfigured(plan: PlanId) {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env[PLANS[plan].envPrice]);
}

export function stripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

function periodEndOf(subscription: Stripe.Subscription) {
  const value = (subscription as Stripe.Subscription & { current_period_end?: number }).current_period_end;
  return typeof value === "number" ? new Date(value * 1000) : null;
}

function priceItems(plan: PlanId) {
  const spec = PLANS[plan];
  const price = process.env[spec.envPrice];
  if (!price) throw new AuthError(`Stripe is configured, but ${spec.envPrice} is not set.`);
  return [{ price, quantity: 1 }];
}

export async function ensureStripeCoupon(promo: {
  code: string;
  percentOff: number;
  discountType?: "PERCENT" | "FIXED" | "FREE" | null;
  amountOffCents?: number | null;
  appliesToPlan?: PlanId | null;
  durationType: "FIRST_MONTH" | "REPEATING" | "FOREVER";
  durationMonths: number | null;
  stripeCouponId?: string | null;
}) {
  const stripe = stripeClient();
  if (!stripe) return null;
  if (promo.stripeCouponId) return promo.stripeCouponId;
  const discountType = promo.discountType ?? (promo.percentOff === 100 ? "FREE" : "PERCENT");
  const repeating = promo.durationType === "REPEATING" || promo.durationType === "FIRST_MONTH";
  const months = promo.durationType === "FIRST_MONTH" ? 1 : promo.durationMonths ?? undefined;
  let appliesTo: { products: string[] } | undefined;
  if (promo.appliesToPlan) {
    const priceId = process.env[PLANS[promo.appliesToPlan].envPrice];
    if (priceId) {
      const price = await stripe.prices.retrieve(priceId);
      const product = typeof price.product === "string" ? price.product : price.product.id;
      appliesTo = { products: [product] };
    }
  }
  const coupon = await stripe.coupons.create({
    name: promo.code,
    ...(discountType === "FIXED"
      ? { amount_off: promo.amountOffCents ?? 0, currency: "usd" }
      : { percent_off: discountType === "FREE" ? 100 : promo.percentOff }),
    duration: promo.durationType === "FOREVER" ? "forever" : repeating && promo.durationType === "FIRST_MONTH" ? "once" : "repeating",
    duration_in_months: promo.durationType === "REPEATING" ? months : undefined,
    ...(appliesTo ? { applies_to: appliesTo } : {}),
    metadata: { code: promo.code, plan: promo.appliesToPlan ?? "ANY" },
  });
  return coupon.id;
}

export async function activateStripeSubscription(input: {
  companyId: string;
  name: string;
  email: string;
  plan: PlanId;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  skipCharge?: boolean;
  couponId?: string | null;
}) {
  const stripe = stripeClient();
  if (!stripe) return { mode: "stub" as const };
  if (input.skipCharge) {
    if (input.stripeSubscriptionId) {
      await stripe.subscriptions.cancel(input.stripeSubscriptionId);
    }
    return { mode: "free" as const, customerId: input.stripeCustomerId, subscriptionId: null, periodEnd: null, status: "active" };
  }
  const items = priceItems(input.plan);
  const discounts = input.couponId ? [{ coupon: input.couponId }] : undefined;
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
      discounts,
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
    discounts: discounts ?? "",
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

export async function createSubscriptionCheckout(input: {
  companyId: string;
  name: string;
  email: string;
  plan: PlanId;
  couponId?: string | null;
  baseUrl: string;
}) {
  const stripe = stripeClient();
  if (!stripe) return null;
  const items = priceItems(input.plan);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer_email: input.email,
    line_items: items.map((item) => ({ price: item.price, quantity: item.quantity })),
    discounts: input.couponId ? [{ coupon: input.couponId }] : undefined,
    success_url: `${input.baseUrl}/signup/complete?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.baseUrl}/signup?plan=${input.plan}&checkout=cancel`,
    metadata: { companyId: input.companyId, signup: "1" },
    subscription_data: { metadata: { companyId: input.companyId } },
  });
  return session.url;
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

export async function readSignupCheckout(sessionId: string) {
  const stripe = stripeClient();
  if (!stripe) return null;
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["subscription"] });
  const companyId = session.metadata?.companyId;
  if (!companyId || session.metadata?.signup !== "1") return null;
  const subscription = session.subscription;
  const subscriptionId = typeof subscription === "string" ? subscription : subscription?.id ?? null;
  const paid = session.payment_status === "paid" || session.status === "complete";
  return {
    companyId,
    paid,
    customerId: typeof session.customer === "string" ? session.customer : session.customer?.id ?? null,
    subscriptionId,
    email: session.customer_email ?? session.customer_details?.email ?? null,
  };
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
