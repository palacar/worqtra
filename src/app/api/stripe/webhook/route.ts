import Stripe from "stripe";
import { prisma } from "@/lib/db";
import { mapStripeStatus } from "@/lib/stripe";
import { recordStripePayment } from "@/server/invoices";
import { activateSignupFromWebhook } from "@/server/signup";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!secret || !key) return Response.json({ received: false, mode: "stub" });
  const stripe = new Stripe(key);
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });
  const event = stripe.webhooks.constructEvent(body, signature, secret);

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const invoiceId = session.metadata?.invoiceId;
    if (invoiceId && session.payment_status === "paid") {
      await recordStripePayment(invoiceId, session.amount_total ?? 0, session.id);
    }
    const companyId = session.metadata?.companyId;
    if (companyId && session.metadata?.signup === "1" && (session.payment_status === "paid" || session.status === "complete")) {
      const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
      await activateSignupFromWebhook(companyId, customerId, subscriptionId);
    }
  }

  if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const subscription = event.data.object as Stripe.Subscription;
    const companyId = subscription.metadata?.companyId;
    if (companyId) {
      const periodEnd = (subscription as Stripe.Subscription & { current_period_end?: number }).current_period_end;
      await prisma.company.update({
        where: { id: companyId },
        data: {
          subscriptionStatus: mapStripeStatus(subscription.status),
          billingMode: "STRIPE",
          stripeSubscriptionId: subscription.id,
          currentPeriodEnd: typeof periodEnd === "number" ? new Date(periodEnd * 1000) : undefined,
        },
      });
    }
  }

  if (event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } | null };
    const subscription = invoice.subscription;
    const subscriptionId = typeof subscription === "string" ? subscription : subscription?.id;
    if (subscriptionId) {
      await prisma.company.updateMany({
        where: { stripeSubscriptionId: subscriptionId },
        data: { subscriptionStatus: "PAST_DUE" },
      });
    }
  }

  return Response.json({ received: true });
}
