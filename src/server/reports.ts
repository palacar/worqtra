import { prisma } from "@/lib/db";
import { agingBucket, invoiceDisplayStatus, jobProfit } from "@/lib/billing-math";
import { addDateKey, dateKeyFromUtcNoon, dateKeyToNoonUtc, daysPastDue, monthRange, zonedDateTime } from "@/lib/dates";
import { hoursBetween, laborCents } from "@/lib/format";
import { assertCan, assertCompany, type Viewer } from "@/lib/guards";

export function parseRange(from?: string, to?: string) {
  const fallback = monthRange();
  const start = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : fallback.from;
  const end = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : fallback.to;
  return start <= end ? { from: start, to: end } : { from: end, to: start };
}

function stampRange(from: string, to: string) {
  return { gte: zonedDateTime(from, "00:00"), lt: zonedDateTime(addDateKey(to, 1), "00:00") };
}

function dayRange(from: string, to: string) {
  return { gte: dateKeyToNoonUtc(from), lte: dateKeyToNoonUtc(to) };
}

export async function getReports(viewer: Viewer, from?: string, to?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "reports.view");
  const range = parseRange(from, to);
  const [payments, invoices, expenses, entries, jobs] = await Promise.all([
    prisma.payment.findMany({
      where: { companyId, receivedAt: stampRange(range.from, range.to) },
      include: { invoice: { include: { client: true } } },
      orderBy: { receivedAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { companyId, status: { not: "VOID" } },
      include: { client: true, job: true },
    }),
    prisma.expense.findMany({
      where: { companyId, spentOn: dayRange(range.from, range.to) },
      include: { job: true, user: true },
      orderBy: { spentOn: "desc" },
    }),
    prisma.timeEntry.findMany({
      where: { companyId, clockIn: stampRange(range.from, range.to), clockOut: { not: null } },
      include: { user: true, job: true },
      orderBy: { clockIn: "desc" },
    }),
    prisma.job.findMany({ where: { companyId }, include: { client: true } }),
  ]);

  const revenue = payments.map((payment) => ({
    id: payment.id,
    date: payment.receivedAt,
    invoiceNumber: payment.invoice.number,
    clientName: payment.invoice.client.name,
    method: payment.method,
    reference: payment.reference,
    amountCents: payment.amountCents,
    source: payment.source,
  }));

  const outstanding = invoices
    .filter((invoice) => invoice.status !== "DRAFT" && invoice.balanceCents > 0 && dateKeyFromUtcNoon(invoice.issueDate) <= range.to)
    .map((invoice) => ({
      id: invoice.id,
      number: invoice.number,
      clientName: invoice.client.name,
      dueDate: invoice.dueDate,
      balanceCents: invoice.balanceCents,
      status: invoiceDisplayStatus(invoice),
      bucket: agingBucket(daysPastDue(invoice.dueDate)),
    }))
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());

  const labor = entries.map((entry) => {
    const hours = hoursBetween(entry.clockIn, entry.clockOut!);
    return {
      id: entry.id,
      person: entry.user.name,
      job: entry.job ? `${entry.job.number} ${entry.job.title}` : "Unassigned",
      jobId: entry.jobId,
      clockIn: entry.clockIn,
      hours,
      costCents: entry.status === "APPROVED" ? laborCents(hours, entry.user.hourlyCostCents) : 0,
      status: entry.status,
    };
  });

  const categoryMap = new Map<string, number>();
  for (const expense of expenses) {
    if (expense.status !== "APPROVED") continue;
    categoryMap.set(expense.category, (categoryMap.get(expense.category) ?? 0) + expense.amountCents);
  }
  const expensesByCategory = [...categoryMap.entries()]
    .map(([category, amountCents]) => ({ category, amountCents }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const invoicedByJob = new Map<string, number>();
  for (const invoice of invoices) {
    if (!invoice.jobId || invoice.status === "VOID") continue;
    if (dateKeyFromUtcNoon(invoice.issueDate) < range.from || dateKeyFromUtcNoon(invoice.issueDate) > range.to) continue;
    invoicedByJob.set(invoice.jobId, (invoicedByJob.get(invoice.jobId) ?? 0) + invoice.totalCents);
  }
  const laborByJob = new Map<string, number>();
  for (const row of labor) {
    if (!row.jobId) continue;
    laborByJob.set(row.jobId, (laborByJob.get(row.jobId) ?? 0) + row.costCents);
  }
  const expenseByJob = new Map<string, number>();
  for (const expense of expenses) {
    if (expense.status !== "APPROVED" || !expense.jobId) continue;
    expenseByJob.set(expense.jobId, (expenseByJob.get(expense.jobId) ?? 0) + expense.amountCents);
  }
  const profitability = jobs
    .map((job) => {
      const invoicedCents = invoicedByJob.get(job.id) ?? 0;
      const laborCost = laborByJob.get(job.id) ?? 0;
      const expenseCents = expenseByJob.get(job.id) ?? 0;
      if (invoicedCents === 0 && laborCost === 0 && expenseCents === 0) return null;
      return {
        id: job.id,
        number: job.number,
        title: job.title,
        clientName: job.client.name,
        invoicedCents,
        laborCents: laborCost,
        expenseCents,
        ...jobProfit({ invoicedCents, laborCents: laborCost, expenseCents }),
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => b.profitCents - a.profitCents);

  const unassignedLabor = labor.filter((row) => !row.jobId).reduce((sum, row) => sum + row.costCents, 0);
  const unassignedExpenses = expenses
    .filter((expense) => expense.status === "APPROVED" && !expense.jobId)
    .reduce((sum, expense) => sum + expense.amountCents, 0);

  const collectedCents = revenue.reduce((sum, row) => sum + row.amountCents, 0);
  const invoicedCents = invoices
    .filter((invoice) => dateKeyFromUtcNoon(invoice.issueDate) >= range.from && dateKeyFromUtcNoon(invoice.issueDate) <= range.to)
    .reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const laborCentsTotal = labor.reduce((sum, row) => sum + row.costCents, 0);
  const expenseCentsTotal = expenses
    .filter((expense) => expense.status === "APPROVED")
    .reduce((sum, expense) => sum + expense.amountCents, 0);

  const agingOrder = ["current", "1-30", "31-60", "61-90", "90+"] as const;
  const aging = agingOrder.map((bucket) => ({
    bucket,
    count: outstanding.filter((row) => row.bucket === bucket).length,
    amountCents: outstanding.filter((row) => row.bucket === bucket).reduce((sum, row) => sum + row.balanceCents, 0),
  }));

  return {
    range,
    revenue,
    outstanding,
    aging,
    labor,
    expenses: expenses.map((expense) => ({
      id: expense.id,
      date: expense.spentOn,
      vendor: expense.vendor,
      category: expense.category,
      job: expense.job ? expense.job.number : "",
      person: expense.user.name,
      amountCents: expense.amountCents,
      status: expense.status,
    })),
    expensesByCategory,
    profitability,
    unassignedLabor,
    unassignedExpenses,
    pnl: {
      collectedCents,
      invoicedCents,
      laborCents: laborCentsTotal,
      expenseCents: expenseCentsTotal,
      netCents: collectedCents - laborCentsTotal - expenseCentsTotal,
    },
  };
}
