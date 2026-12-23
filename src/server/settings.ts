import { z } from "zod";
import { prisma } from "@/lib/db";
import { accessRole, assertCan, assertCompany, AuthError, type Viewer } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { removeUpload, saveUpload } from "@/lib/storage";
import { requireActiveCompany } from "@/server/scope";

const settingsSchema = z.object({
  name: z.string().trim().min(2, "Company name is required.").max(160),
  email: z.string().trim().email("Enter a billing email."),
  phone: z.string().max(40).optional().default(""),
  website: z.string().max(160).optional().default(""),
  addressLine: z.string().max(160).optional().default(""),
  city: z.string().max(80).optional().default(""),
  state: z.string().max(40).optional().default(""),
  postalCode: z.string().max(20).optional().default(""),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color such as #9a3412."),
  defaultTaxPercent: z.number().min(0).max(30),
  estimateTerms: z.string().max(4000).optional().default(""),
  invoiceTerms: z.string().max(4000).optional().default(""),
});

const emailTemplateSchema = z.object({
  quoteEmailSubject: z.string().max(200).optional().default(""),
  quoteEmailBody: z.string().max(4000).optional().default(""),
  invoiceEmailSubject: z.string().max(200).optional().default(""),
  invoiceEmailBody: z.string().max(4000).optional().default(""),
});

function blankToNull(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export async function getSettings(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  if (viewer.role === "TECHNICIAN") {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true, email: true },
    });
    return { company, activeUsers: 0, technician: true as const };
  }
  const [company, users] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId } }),
    prisma.user.count({ where: { companyId, active: true, role: { in: ["ADMIN", "MANAGER", "TECHNICIAN"] } } }),
  ]);
  return { company, activeUsers: users, technician: false as const };
}

export async function updateSettings(viewer: Viewer, input: unknown, logo: File | null) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "company.settings");
  const company = await requireActiveCompany(companyId, viewer);
  const data = settingsSchema.parse(input);
  let logoPath = company.logoPath;
  if (logo && logo.size > 0) {
    const next = await saveUpload(companyId, logo, {
      prefix: "logo",
      maxBytes: 2 * 1024 * 1024,
      allowed: ["image/png", "image/jpeg", "image/webp"],
    });
    if (logoPath && logoPath !== next) removeUpload(logoPath);
    logoPath = next;
  }
  return prisma.company.update({
    where: { id: companyId },
    data: { ...data, email: data.email.toLowerCase(), logoPath },
  });
}

function assertCanManageLogo(viewer: Viewer) {
  const role = accessRole(viewer);
  if (!can(role, "company.logo") && !can(role, "company.settings")) {
    throw new AuthError("You do not have permission to do that.");
  }
}

export async function saveCompanyLogo(viewer: Viewer, logo: File | null, remove = false) {
  const companyId = assertCompany(viewer);
  assertCanManageLogo(viewer);
  const company = await requireActiveCompany(companyId, viewer);
  if (remove) {
    if (company.logoPath) removeUpload(company.logoPath);
    return prisma.company.update({ where: { id: companyId }, data: { logoPath: null } });
  }
  if (!logo || logo.size <= 0) throw new AuthError("Choose a logo image to upload.");
  const next = await saveUpload(companyId, logo, {
    prefix: "logo",
    maxBytes: 2 * 1024 * 1024,
    allowed: ["image/png", "image/jpeg", "image/webp"],
  });
  if (company.logoPath && company.logoPath !== next) removeUpload(company.logoPath);
  return prisma.company.update({ where: { id: companyId }, data: { logoPath: next } });
}

export async function updateEmailTemplates(viewer: Viewer, input: unknown) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "company.emailTemplates");
  await requireActiveCompany(companyId, viewer);
  const data = emailTemplateSchema.parse(input);
  return prisma.company.update({
    where: { id: companyId },
    data: {
      quoteEmailSubject: blankToNull(data.quoteEmailSubject),
      quoteEmailBody: blankToNull(data.quoteEmailBody),
      invoiceEmailSubject: blankToNull(data.invoiceEmailSubject),
      invoiceEmailBody: blankToNull(data.invoiceEmailBody),
    },
  });
}

export async function resetEmailTemplate(viewer: Viewer, kind: "quote" | "invoice") {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "company.emailTemplates");
  await requireActiveCompany(companyId, viewer);
  return prisma.company.update({
    where: { id: companyId },
    data:
      kind === "quote"
        ? { quoteEmailSubject: null, quoteEmailBody: null }
        : { invoiceEmailSubject: null, invoiceEmailBody: null },
  });
}
