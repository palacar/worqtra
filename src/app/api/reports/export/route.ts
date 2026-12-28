import { formatHours, money, oneParam, toCsv } from "@/lib/format";
import { formatWhen } from "@/lib/dates";
import { PAYMENT_LABEL } from "@/lib/labels";
import { getReports } from "@/server/reports";
import { requireViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await requireViewer();
  const url = new URL(request.url);
  const report = url.searchParams.get("report") || "revenue";
  const data = await getReports(viewer, oneParam(url.searchParams.get("from") || undefined), oneParam(url.searchParams.get("to") || undefined));
  let csv = "";
  if (report === "revenue") {
    csv = toCsv(
      ["Date", "Invoice", "Client", "Method", "Reference", "Amount"],
      data.revenue.map((row) => [formatWhen(row.date), row.invoiceNumber, row.clientName, PAYMENT_LABEL[row.method] ?? row.method, row.reference || "", money(row.amountCents)]),
    );
  } else if (report === "outstanding") {
    csv = toCsv(
      ["Invoice", "Client", "Due", "Bucket", "Balance"],
      data.outstanding.map((row) => [row.number, row.clientName, formatWhen(row.dueDate), row.bucket, money(row.balanceCents)]),
    );
  } else if (report === "profit") {
    csv = toCsv(
      ["Job", "Client", "Invoiced", "Labor", "Expenses", "Profit"],
      data.profitability.map((row) => [row.number, row.clientName, money(row.invoicedCents), money(row.laborCents), money(row.expenseCents), money(row.profitCents)]),
    );
  } else if (report === "labor") {
    csv = toCsv(
      ["Person", "Job", "Hours", "Cost", "Status"],
      data.labor.map((row) => [row.person, row.job, formatHours(row.hours), money(row.costCents), row.status]),
    );
  } else if (report === "expenses") {
    csv = toCsv(
      ["Category", "Amount"],
      data.expensesByCategory.map((row) => [row.category, money(row.amountCents)]),
    );
  } else {
    return new Response("Unknown report", { status: 400 });
  }
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${report}.csv"`,
    },
  });
}
