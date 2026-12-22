import { redirect } from "next/navigation";
import { accessRole } from "@/lib/guards";
import Link from "next/link";
import { ExpenseForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";
import { RunButton } from "@/components/run-button";
import { StatusBadge } from "@/components/status-badge";
import { formatWhen, todayKey } from "@/lib/dates";
import { money } from "@/lib/format";
import { can } from "@/lib/permissions";
import { reviewExpenseAction } from "@/server/actions";
import { listExpenses } from "@/server/expenses";
import { assignableJobs } from "@/server/time";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage() {
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") redirect("/dashboard");
  const [expenses, jobs] = await Promise.all([listExpenses(viewer), assignableJobs(viewer)]);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div>
        <PageHeader eyebrow="Money" title="Expenses" description="Submit a receipt against a job. Managers approve it before it lands in profit." />
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id} className="border-t border-line align-top">
                  <td className="px-4 py-3">{formatWhen(expense.spentOn)}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{expense.vendor}</p>
                    <p className="text-xs text-stone-500">
                      {expense.user.name}
                      {expense.job ? ` · ${expense.job.number}` : ""}
                    </p>
                    {expense.receiptPath ? (
                      <a className="text-xs text-copper" href={`/api/files/${expense.receiptPath}`}>
                        {expense.receiptName || "Receipt"}
                      </a>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{expense.category}</td>
                  <td className="px-4 py-3 text-right">{money(expense.amountCents)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={expense.status} />
                    {can(accessRole(viewer), "expenses.approve") && expense.status === "SUBMITTED" ? (
                      <div className="mt-2 flex gap-2">
                        <RunButton label="Approve" run={reviewExpenseAction.bind(null, expense.id, "APPROVED", "")} />
                        <RunButton label="Reject" variant="ghost" run={reviewExpenseAction.bind(null, expense.id, "REJECTED", "")} />
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <aside className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="mb-3 font-serif text-2xl">Log an expense</h2>
        <ExpenseForm jobs={jobs.map((job) => ({ id: job.id, label: `${job.number} · ${job.title}` }))} today={todayKey()} />
        <Link className="mt-4 block text-sm text-copper" href="/bookkeeping">
          Open the ledger
        </Link>
      </aside>
    </div>
  );
}
