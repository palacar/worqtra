import { hashPassword } from "@/lib/password";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthError } from "@/lib/guards";
import { slugify } from "@/lib/utils";
import { normalizePromoCode } from "@/lib/billing";
import { CARD_CHECKOUT_PENDING, parseSignupPlan, signupQuote, stripeCheckoutReady } from "@/lib/signup-quote";
import { createSubscriptionCheckout, ensureStripeCoupon, readSignupCheckout } from "@/lib/stripe";
import { previewPromoCode, redeemPromoForCompany, validatePromoCode } from "@/server/promos";
import { deleteCompanyRecords } from "@/server/company-delete";
import { recordCompanyCreated, recordSubscriptionEvent } from "@/server/subscription-events";
import { billedMonthlyCents } from "@/lib/billing";
import type { PlanId } from "@/lib/plans";

const signupSchema = z.object({
  name: z.string().trim().min(2, "Company name is required.").max(160),
  email: z.string().trim().email("Enter a work email.").optional(),
  plan: z.enum(["STARTER", "GROWTH", "BUSINESS"]),
  adminName: z.string().trim().min(1, "Your full name is required.").max(120),
  adminEmail: z.string().trim().email("Enter a work email."),
  adminPassword: z.string().min(10, "Use at least 10 characters.").regex(/[a-z]/, "Add a lowercase letter.").regex(/[A-Z]/, "Add an uppercase letter.").regex(/[0-9]/, "Add a number."),
  phone: z.string().max(40).optional().default(""),
  city: z.string().max(80).optional().default(""),
  state: z.string().max(40).optional().default(""),
  promoCode: z.string().max(40).optional().default(""),
  acceptedLegal: z.literal(true, { errorMap: () => ({ message: "Agree to the Terms of Service and Privacy Policy." }) }),
});

export async function quoteSignup(planValue: string, promoCode = "") {
  const plan = parseSignupPlan(planValue);
  if (!promoCode.trim()) {
    return { ...signupQuote(plan), stripeReady: stripeCheckoutReady(plan), cardCheckoutPending: CARD_CHECKOUT_PENDING };
  }
  const preview = await previewPromoCode(promoCode);
  const quotedPlan = preview.appliesToPlan ?? plan;
  const promo = await validatePromoCode(promoCode, quotedPlan);
  return {
    ...signupQuote(quotedPlan, promo),
    stripeReady: stripeCheckoutReady(quotedPlan),
    cardCheckoutPending: CARD_CHECKOUT_PENDING,
  };
}

async function createSignupWorkspace(
  data: z.infer<typeof signupSchema>,
  status: "ACTIVE" | "INCOMPLETE",
) {
  const adminEmail = data.adminEmail.toLowerCase();
  const companyEmail = (data.email || data.adminEmail).toLowerCase();
  let slug = slugify(data.name);
  const clash = await prisma.company.findUnique({ where: { slug } });
  if (clash) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  const company = await prisma.company.create({
    data: {
      name: data.name,
      slug,
      email: companyEmail,
      phone: data.phone || "",
      city: data.city || "",
      state: data.state || "",
      plan: data.plan,
      subscriptionStatus: status,
      billingMode: "STUB",
      currentPeriodEnd: null,
      estimateTerms: "This estimate is valid for 30 days. Work is scheduled after approval.",
      invoiceTerms: "Payment is due within 14 days of the invoice date.",
    },
  });
  const user = await prisma.user.create({
    data: {
      companyId: company.id,
      name: data.adminName,
      email: adminEmail,
      passwordHash: await hashPassword(data.adminPassword),
      role: "ADMIN",
    },
  });
  let promoNote = "";
  if (data.promoCode.trim()) {
    const promo = await redeemPromoForCompany(company.id, data.promoCode, data.plan);
    promoNote = ` Promo ${promo.code} applied: ${promo.description}.`;
  }
  await prisma.billingEvent.create({
    data: {
      companyId: company.id,
      message:
        status === "ACTIVE"
          ? `Company signed up on the ${data.plan} plan at $0.00 due today. No card was charged.${promoNote}`
          : `Company started checkout on the ${data.plan} plan.${promoNote}`,
    },
  });
  await recordCompanyCreated(company.id);
  const { recordLegalAcceptance } = await import("@/server/legal");
  await recordLegalAcceptance({ userId: user.id, companyId: company.id });
  return { company, user };
}

export async function signupCompany(input: unknown) {
  return startSignup(input, "http://127.0.0.1:43123");
}

export async function startSignup(input: unknown, baseUrl: string) {
  const data = signupSchema.parse(input);
  const adminEmail = data.adminEmail.toLowerCase();
  const taken = await prisma.user.findUnique({ where: { email: adminEmail }, include: { company: true } });
  if (taken?.company?.subscriptionStatus === "INCOMPLETE" && taken.companyId) {
    await deleteCompanyRecords(taken.companyId);
  } else if (taken) {
    throw new AuthError("That admin email already has an account.");
  }
  if (data.promoCode.trim()) await validatePromoCode(data.promoCode, data.plan);
  const quote = await quoteSignup(data.plan, data.promoCode);
  if (quote.dueTodayCents === 0) {
    const created = await createSignupWorkspace(data, "ACTIVE");
    return { ...created, checkoutUrl: null as string | null, dueTodayCents: 0 };
  }
  if (!stripeCheckoutReady(data.plan)) {
    throw new AuthError(CARD_CHECKOUT_PENDING);
  }
  const created = await createSignupWorkspace(data, "INCOMPLETE");
  try {
    let couponId: string | null = null;
    if (data.promoCode.trim()) {
      const promo = await prisma.promoCode.findUnique({ where: { code: normalizePromoCode(data.promoCode) } });
      if (promo) couponId = promo.stripeCouponId ?? (await ensureStripeCoupon(promo));
    }
    const checkoutUrl = await createSubscriptionCheckout({
      companyId: created.company.id,
      name: created.company.name,
      email: created.user.email,
      plan: data.plan as PlanId,
      couponId,
      baseUrl,
    });
    if (!checkoutUrl) throw new AuthError(CARD_CHECKOUT_PENDING);
    return { ...created, checkoutUrl, dueTodayCents: quote.dueTodayCents };
  } catch (error) {
    await deleteCompanyRecords(created.company.id);
    if (error instanceof AuthError) throw error;
    throw new AuthError("Card checkout could not start. Try again in a moment.");
  }
}

export async function activateSignupCheckout(sessionId: string) {
  const session = await readSignupCheckout(sessionId);
  if (!session?.paid) throw new AuthError("Checkout is not complete yet.");
  const company = await prisma.company.findUnique({
    where: { id: session.companyId },
    include: { users: { where: { role: "ADMIN", active: true }, take: 1 } },
  });
  if (!company) throw new AuthError("That workspace could not be found.");
  const user = company.users[0];
  if (!user) throw new AuthError("That workspace could not be found.");
  await prisma.company.update({
    where: { id: company.id },
    data: {
      subscriptionStatus: "ACTIVE",
      billingMode: "STRIPE",
      stripeCustomerId: session.customerId,
      stripeSubscriptionId: session.subscriptionId,
    },
  });
  await prisma.billingEvent.create({
    data: { companyId: company.id, message: "Stripe Checkout completed. The workspace is active." },
  });
  const active = await prisma.company.findUnique({ where: { id: company.id } });
  if (active) {
    await recordSubscriptionEvent({
      companyId: company.id,
      type: "REACTIVATED",
      oldPlan: company.plan,
      newPlan: active.plan,
      amountCents: billedMonthlyCents(active),
    });
  }
  return { company, user };
}

export async function activateSignupFromWebhook(companyId: string, customerId?: string | null, subscriptionId?: string | null) {
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return;
  await prisma.company.update({
    where: { id: companyId },
    data: {
      subscriptionStatus: "ACTIVE",
      billingMode: "STRIPE",
      stripeCustomerId: customerId ?? company.stripeCustomerId,
      stripeSubscriptionId: subscriptionId ?? company.stripeSubscriptionId,
    },
  });
  const active = await prisma.company.findUnique({ where: { id: companyId } });
  if (active && company.subscriptionStatus !== "ACTIVE") {
    await recordSubscriptionEvent({
      companyId,
      type: "REACTIVATED",
      oldPlan: company.plan,
      newPlan: active.plan,
      amountCents: billedMonthlyCents(active),
    });
  }
}
