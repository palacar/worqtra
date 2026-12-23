import { prisma } from "@/lib/db";

const fields = {
  estimate: "estimateSeq",
  invoice: "invoiceSeq",
  job: "jobSeq",
  request: "requestSeq",
} as const;

const prefixes = { estimate: "EST", invoice: "INV", job: "JOB", request: "REQ" } as const;

export async function nextNumber(companyId: string, kind: keyof typeof fields) {
  const field = fields[kind];
  const updated = await prisma.company.update({
    where: { id: companyId },
    data: { [field]: { increment: 1 } },
    select: { estimateSeq: true, invoiceSeq: true, jobSeq: true, requestSeq: true },
  });
  return `${prefixes[kind]}-${updated[field]}`;
}

export function lineData(
  lines: { description: string; details?: string | null; quantity: number; unitPriceCents: number; taxable: boolean }[],
) {
  return lines.map((line, index) => ({
    description: line.description,
    details: line.details?.trim() ? line.details.trim() : null,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    taxable: line.taxable,
    sortOrder: index,
  }));
}
