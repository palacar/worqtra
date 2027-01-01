import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AuthError } from "@/lib/guards";

export type DocKind = "estimate" | "invoice" | "job" | "request";

const seqField = {
  estimate: "estimateSeq",
  invoice: "invoiceSeq",
  job: "jobSeq",
  request: "requestSeq",
} as const;

const prefixField = {
  estimate: "estimatePrefix",
  invoice: "invoicePrefix",
  job: "jobPrefix",
  request: "requestPrefix",
} as const;

export function parseDocumentNumber(value: string) {
  const match = value.trim().match(/(\d+)\s*$/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isInteger(parsed) ? parsed : null;
}

export function formatDocumentNumber(prefix: string, value: number) {
  const clean = prefix.trim().replace(/-+$/, "");
  return clean ? `${clean}-${value}` : String(value);
}

export function documentNumberLabel(kind: DocKind, number: string) {
  const noun = kind === "estimate" ? "Quote" : kind === "invoice" ? "Invoice" : kind === "job" ? "Job" : "Request";
  return `${noun} #${number}`;
}

async function highestUsed(tx: Prisma.TransactionClient, companyId: string, kind: DocKind) {
  const rows =
    kind === "estimate"
      ? await tx.estimate.findMany({ where: { companyId }, select: { number: true } })
      : kind === "invoice"
        ? await tx.invoice.findMany({ where: { companyId }, select: { number: true } })
        : kind === "job"
          ? await tx.job.findMany({ where: { companyId }, select: { number: true } })
          : await tx.request.findMany({ where: { companyId }, select: { number: true } });
  return rows.reduce((max, row) => Math.max(max, parseDocumentNumber(row.number) ?? 0), 0);
}

export async function peekNextNumber(companyId: string, kind: DocKind) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const highest = await prisma.$transaction((tx) => highestUsed(tx, companyId, kind));
  const next = Math.max(company[seqField[kind]], highest) + 1;
  return formatDocumentNumber(company[prefixField[kind]], next);
}

export async function nextNumber(companyId: string, kind: DocKind) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Company" WHERE id = ${companyId} FOR UPDATE`;
    const company = await tx.company.findUniqueOrThrow({ where: { id: companyId } });
    const highest = await highestUsed(tx, companyId, kind);
    const next = Math.max(company[seqField[kind]], highest) + 1;
    await tx.company.update({ where: { id: companyId }, data: { [seqField[kind]]: next } });
    return formatDocumentNumber(company[prefixField[kind]], next);
  });
}

export async function bumpNumberCounter(companyId: string, kind: DocKind, number: string) {
  const parsed = parseDocumentNumber(number);
  if (parsed == null) return;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Company" WHERE id = ${companyId} FOR UPDATE`;
    const company = await tx.company.findUniqueOrThrow({ where: { id: companyId } });
    if (parsed > company[seqField[kind]]) {
      await tx.company.update({ where: { id: companyId }, data: { [seqField[kind]]: parsed } });
    }
  });
}

export async function assertUniqueNumber(companyId: string, kind: DocKind, number: string, exceptId?: string) {
  const trimmed = number.trim();
  if (!trimmed) throw new AuthError("Enter a document number.");
  const clash =
    kind === "estimate"
      ? await prisma.estimate.findFirst({ where: { companyId, number: trimmed, ...(exceptId ? { id: { not: exceptId } } : {}) } })
      : kind === "invoice"
        ? await prisma.invoice.findFirst({ where: { companyId, number: trimmed, ...(exceptId ? { id: { not: exceptId } } : {}) } })
        : kind === "job"
          ? await prisma.job.findFirst({ where: { companyId, number: trimmed, ...(exceptId ? { id: { not: exceptId } } : {}) } })
          : await prisma.request.findFirst({ where: { companyId, number: trimmed, ...(exceptId ? { id: { not: exceptId } } : {}) } });
  if (clash) throw new AuthError("Number already in use.");
  return trimmed;
}

export async function duplicateNumbers(companyId: string, kind: DocKind) {
  const rows =
    kind === "estimate"
      ? await prisma.estimate.findMany({ where: { companyId }, select: { id: true, number: true } })
      : kind === "invoice"
        ? await prisma.invoice.findMany({ where: { companyId }, select: { id: true, number: true } })
        : kind === "job"
          ? await prisma.job.findMany({ where: { companyId }, select: { id: true, number: true } })
          : await prisma.request.findMany({ where: { companyId }, select: { id: true, number: true } });
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.number, (counts.get(row.number) ?? 0) + 1);
  return [...counts.entries()].filter(([, count]) => count > 1).map(([number]) => number);
}

export function lineData(
  lines: { description: string; details?: string | null; quantity: number; unitPriceCents: number; taxable: boolean; kind?: string }[],
) {
  return lines.map((line, index) => ({
    description: line.description,
    details: line.details?.trim() ? line.details.trim() : null,
    quantity: line.kind === "TEXT" ? 0 : line.quantity,
    unitPriceCents: line.kind === "TEXT" ? 0 : line.unitPriceCents,
    taxable: line.kind === "TEXT" ? false : line.taxable,
    kind: line.kind === "TEXT" ? "TEXT" : "ITEM",
    sortOrder: index,
  }));
}
