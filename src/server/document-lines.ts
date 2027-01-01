import type { Prisma } from "@prisma/client";

type LineInput = {
  id?: string;
  description: string;
  details?: string | null;
  quantity: number;
  unitPriceCents: number;
  taxable: boolean;
  kind?: string;
};

function lineFields(line: LineInput, index: number) {
  return {
    description: line.description,
    details: line.details?.trim() ? line.details.trim() : null,
    quantity: line.kind === "TEXT" ? 0 : line.quantity,
    unitPriceCents: line.kind === "TEXT" ? 0 : line.unitPriceCents,
    taxable: line.kind === "TEXT" ? false : line.taxable,
    kind: line.kind === "TEXT" ? "TEXT" : "ITEM",
    sortOrder: index,
  };
}

export async function syncEstimateLines(tx: Prisma.TransactionClient, estimateId: string, lines: LineInput[]) {
  const existing = await tx.estimateLine.findMany({ where: { estimateId }, select: { id: true } });
  const existingIds = new Set(existing.map((row) => row.id));
  const kept = new Set(lines.map((line) => line.id).filter((id): id is string => Boolean(id && existingIds.has(id))));
  const removed = existing.filter((row) => !kept.has(row.id)).map((row) => row.id);
  if (removed.length) {
    await tx.documentImage.updateMany({
      where: { documentType: "ESTIMATE", documentId: estimateId, lineId: { in: removed } },
      data: { lineId: null },
    });
    await tx.estimateLine.deleteMany({ where: { estimateId, id: { in: removed } } });
  }
  for (const [index, line] of lines.entries()) {
    const data = lineFields(line, index);
    if (line.id && kept.has(line.id)) await tx.estimateLine.update({ where: { id: line.id }, data });
    else await tx.estimateLine.create({ data: { ...data, estimateId } });
  }
}

export async function syncInvoiceLines(tx: Prisma.TransactionClient, invoiceId: string, lines: LineInput[]) {
  const existing = await tx.invoiceLine.findMany({ where: { invoiceId }, select: { id: true } });
  const existingIds = new Set(existing.map((row) => row.id));
  const kept = new Set(lines.map((line) => line.id).filter((id): id is string => Boolean(id && existingIds.has(id))));
  const removed = existing.filter((row) => !kept.has(row.id)).map((row) => row.id);
  if (removed.length) {
    await tx.documentImage.updateMany({
      where: { documentType: "INVOICE", documentId: invoiceId, lineId: { in: removed } },
      data: { lineId: null },
    });
    await tx.invoiceLine.deleteMany({ where: { invoiceId, id: { in: removed } } });
  }
  for (const [index, line] of lines.entries()) {
    const data = lineFields(line, index);
    if (line.id && kept.has(line.id)) await tx.invoiceLine.update({ where: { id: line.id }, data });
    else await tx.invoiceLine.create({ data: { ...data, invoiceId } });
  }
}
