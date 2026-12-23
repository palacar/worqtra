import { hashPassword } from "@/lib/password";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { addDateKey, dateKeyToNoonUtc, todayKey } from "@/lib/dates";
import { AuthError } from "@/lib/guards";
import { slugify } from "@/lib/utils";
import { redeemPromoForCompany, validatePromoCode } from "@/server/promos";

const signupSchema = z.object({
  name: z.string().trim().min(2, "Company name is required.").max(160),
  email: z.string().trim().email("Enter a company email."),
  plan: z.enum(["STARTER", "GROWTH", "BUSINESS"]),
  adminName: z.string().trim().min(1, "Admin name is required.").max(120),
  adminEmail: z.string().trim().email("Enter the admin email."),
  adminPassword: z.string().min(8, "Use at least 8 characters."),
  phone: z.string().max(40).optional().default(""),
  city: z.string().max(80).optional().default(""),
  state: z.string().max(40).optional().default(""),
  promoCode: z.string().max(40).optional().default(""),
});

export async function signupCompany(input: unknown) {
  const data = signupSchema.parse(input);
  const adminEmail = data.adminEmail.toLowerCase();
  const taken = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (taken) throw new AuthError("That admin email already has an account.");
  if (data.promoCode.trim()) await validatePromoCode(data.promoCode, data.plan);
  let slug = slugify(data.name);
  const clash = await prisma.company.findUnique({ where: { slug } });
  if (clash) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  const periodEnd = dateKeyToNoonUtc(addDateKey(todayKey(), 14));
  const company = await prisma.company.create({
    data: {
      name: data.name,
      slug,
      email: data.email.toLowerCase(),
      phone: data.phone || "",
      city: data.city || "",
      state: data.state || "",
      plan: data.plan,
      subscriptionStatus: "TRIALING",
      billingMode: "STUB",
      currentPeriodEnd: periodEnd,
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
      message: `Company signed up on the ${data.plan} plan. Trial through ${periodEnd.toISOString().slice(0, 10)}.${promoNote}`,
    },
  });
  return { company, user };
}
