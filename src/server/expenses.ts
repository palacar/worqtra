import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateKeyToNoonUtc } from "@/lib/dates";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { EXPENSE_CATEGORIES } from "@/lib/labels";
import { saveUpload } from "@/lib/storage";
import { requireActiveCompany, requireJob } from "@/server/scope";

const expenseSchema = z.object({
  amountCents: z.number().int().positive("Enter an amount."),
  category: z.enum(EXPENSE_CATEGORIES),
  vendor: z.string().trim().min(1, "Vendor is required.").max(160),
  description: z.string().max(2000).optional().default(""),
  spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date of the expense."),
  jobId: z.string().nullable().optional().transform((value) => value || null),
});

export async function listExpenses(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "expenses.view");
  return prisma.expense.findMany({
    where: {
      companyId,
      ...(viewer.role === "TECHNICIAN" ? { userId: viewer.userId } : {}),
    },
    include: { user: true, job: true },
    orderBy: { spentOn: "desc" },
  });
}

export async function createExpense(viewer: Viewer, input: unknown, file: File | null) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "expenses.view");
  await requireActiveCompany(companyId, viewer);
  const data = expenseSchema.parse(input);
  if (data.jobId) await requireJob(viewer, data.jobId);
  let receiptPath: string | null = null;
  let receiptName: string | null = null;
  if (file && file.size > 0) {
    receiptPath = await saveUpload(companyId, file, {
      prefix: "receipt",
      maxBytes: 5 * 1024 * 1024,
      allowed: ["image/png", "image/jpeg", "image/webp", "application/pdf"],
    });
    receiptName = file.name.slice(0, 180);
  }
  return prisma.expense.create({
    data: {
      companyId,
      userId: viewer.userId,
      jobId: data.jobId,
      amountCents: data.amountCents,
      category: data.category,
      vendor: data.vendor,
      description: data.description || "",
      spentOn: dateKeyToNoonUtc(data.spentOn),
      receiptPath,
      receiptName,
      status: "SUBMITTED",
    },
  });
}

export async function reviewExpense(viewer: Viewer, id: string, decision: "APPROVED" | "REJECTED", reviewNote = "") {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "expenses.approve");
  await requireActiveCompany(companyId, viewer);
  const expense = await prisma.expense.findFirst({ where: { id, companyId } });
  if (!expense) throw new AuthError("That expense is not in your company.");
  if (expense.status !== "SUBMITTED") throw new AuthError("Only submitted expenses can be reviewed.");
  return prisma.expense.update({
    where: { id },
    data: {
      status: decision,
      reviewNote: reviewNote.trim(),
      approvedById: viewer.userId,
      approvedAt: new Date(),
    },
  });
}
