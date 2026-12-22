import { z } from "zod";
import { computeTotals } from "@/lib/billing-math";
import { prisma } from "@/lib/db";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { templateLinesToEstimateLines } from "@/lib/quote-templates";
import { decimalToNumber, requireActiveCompany } from "@/server/scope";

const itemSchema = z.object({
  name: z.string().trim().min(1, "Each template line needs a name.").max(160),
  description: z.string().max(1000).optional().default(""),
  quantity: z.number().positive("Quantity must be greater than zero.").max(100000),
  unitPriceCents: z.number().int().min(0).max(100_000_000),
  taxable: z.boolean().optional().default(true),
});

const templateSchema = z.object({
  name: z.string().trim().min(1, "Name the template.").max(160),
  title: z.string().trim().min(1, "Add a quote title.").max(160),
  descriptionOfWork: z.string().max(4000).optional().default(""),
  clientNotes: z.string().max(4000).optional().default(""),
  items: z.array(itemSchema).min(1, "Add at least one line.").max(80),
});

const templateInclude = { items: { orderBy: { sortOrder: "asc" as const } } };

function assertOffice(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  return companyId;
}

export async function listQuoteTemplates(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.view");
  return prisma.quoteTemplate.findMany({
    where: { companyId },
    include: templateInclude,
    orderBy: { name: "asc" },
  });
}

export async function getQuoteTemplate(viewer: Viewer, id: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.view");
  return prisma.quoteTemplate.findFirst({ where: { id, companyId }, include: templateInclude });
}

export async function saveQuoteTemplate(viewer: Viewer, input: unknown, id?: string) {
  const companyId = assertOffice(viewer);
  await requireActiveCompany(companyId, viewer);
  const data = templateSchema.parse(input);
  const items = data.items.map((item, index) => ({
    name: item.name,
    description: item.description ?? "",
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    taxable: item.taxable ?? true,
    sortOrder: index,
  }));
  if (id) {
    const existing = await prisma.quoteTemplate.findFirst({ where: { id, companyId } });
    if (!existing) throw new AuthError("That template is not in your company.");
    await prisma.$transaction([
      prisma.quoteTemplateItem.deleteMany({ where: { templateId: id } }),
      prisma.quoteTemplate.update({
        where: { id },
        data: {
          name: data.name,
          title: data.title,
          descriptionOfWork: data.descriptionOfWork ?? "",
          clientNotes: data.clientNotes ?? "",
          items: { create: items },
        },
      }),
    ]);
    return prisma.quoteTemplate.findFirstOrThrow({ where: { id, companyId }, include: templateInclude });
  }
  return prisma.quoteTemplate.create({
    data: {
      companyId,
      name: data.name,
      title: data.title,
      descriptionOfWork: data.descriptionOfWork ?? "",
      clientNotes: data.clientNotes ?? "",
      items: { create: items },
    },
    include: templateInclude,
  });
}

export async function deleteQuoteTemplate(viewer: Viewer, id: string) {
  const companyId = assertOffice(viewer);
  await requireActiveCompany(companyId, viewer);
  const existing = await prisma.quoteTemplate.findFirst({ where: { id, companyId } });
  if (!existing) throw new AuthError("That template is not in your company.");
  await prisma.quoteTemplate.delete({ where: { id } });
}

export async function saveEstimateAsTemplate(viewer: Viewer, estimateId: string, name?: string) {
  const companyId = assertOffice(viewer);
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({
    where: { id: estimateId, companyId },
    include: { lines: { orderBy: { sortOrder: "asc" } } },
  });
  if (!estimate) throw new AuthError("That quote is not in your company.");
  return saveQuoteTemplate(viewer, {
    name: name?.trim() || estimate.title,
    title: estimate.title,
    descriptionOfWork: estimate.descriptionOfWork ?? "",
    clientNotes: estimate.notes,
    items: estimate.lines.map((line) => ({
      name: line.description.split(/\n| — /)[0] || line.description,
      description: line.description.includes(" — ")
        ? line.description.split(" — ").slice(1).join(" — ")
        : line.description.includes("\n")
          ? line.description.split("\n").slice(1).join("\n")
          : "",
      quantity: decimalToNumber(line.quantity),
      unitPriceCents: line.unitPriceCents,
      taxable: line.taxable,
    })),
  });
}

export async function applyQuoteTemplate(viewer: Viewer, estimateId: string, templateId: string) {
  const companyId = assertOffice(viewer);
  await requireActiveCompany(companyId, viewer);
  const [estimate, template] = await Promise.all([
    prisma.estimate.findFirst({ where: { id: estimateId, companyId } }),
    prisma.quoteTemplate.findFirst({ where: { id: templateId, companyId }, include: templateInclude }),
  ]);
  if (!estimate) throw new AuthError("That quote is not in your company.");
  if (!template) throw new AuthError("That template is not in your company.");
  if (estimate.status === "DECLINED") throw new AuthError("Declined estimates stay locked.");
  const lines = templateLinesToEstimateLines(
    template.items.map((item) => ({
      name: item.name,
      description: item.description,
      quantity: decimalToNumber(item.quantity),
      unitPriceCents: item.unitPriceCents,
      taxable: item.taxable,
    })),
  );
  const totals = computeTotals({
    lines,
    taxPercent: Number(estimate.taxPercent),
    discountType: estimate.discountType,
    discountPercent: Number(estimate.discountPercent),
    discountCents: estimate.discountCents,
  });
  await prisma.$transaction([
    prisma.estimateLine.deleteMany({ where: { estimateId } }),
    prisma.estimate.update({
      where: { id: estimateId },
      data: {
        title: template.title,
        descriptionOfWork: template.descriptionOfWork || null,
        notes: template.clientNotes,
        subtotalCents: totals.subtotalCents,
        taxCents: totals.taxCents,
        totalCents: totals.totalCents,
        lines: {
          create: lines.map((line, index) => ({ ...line, sortOrder: index })),
        },
      },
    }),
  ]);
  return prisma.estimate.findFirstOrThrow({
    where: { id: estimateId, companyId },
    include: { lines: { orderBy: { sortOrder: "asc" } }, client: true, property: true },
  });
}

export function serializeQuoteTemplate(template: Awaited<ReturnType<typeof listQuoteTemplates>>[number]) {
  return {
    id: template.id,
    name: template.name,
    title: template.title,
    descriptionOfWork: template.descriptionOfWork,
    clientNotes: template.clientNotes,
    items: template.items.map((item) => ({
      name: item.name,
      description: item.description,
      quantity: decimalToNumber(item.quantity),
      unitPriceCents: item.unitPriceCents,
      taxable: item.taxable,
    })),
  };
}
