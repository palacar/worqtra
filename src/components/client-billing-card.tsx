"use client";

import { useState } from "react";
import Link from "next/link";
import { Receipt, Wallet } from "lucide-react";
import { ClientCardPager } from "@/components/client-card-pager";
import { CLIENT_CARD_PAGE_SIZE, pageSlice, type BillingRow } from "@/lib/client-work";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";

export function ClientBillingCard({
  rows,
  balanceCents,
  allowCardPayments,
}: {
  rows: BillingRow[];
  balanceCents: number;
  allowCardPayments: boolean;
}) {
  const [page, setPage] = useState(1);
  const paged = pageSlice(rows, page, CLIENT_CARD_PAGE_SIZE);

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="px-4 py-3">
        <h2 className="text-sm font-semibold">Billing</h2>
      </div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-stone-500">
            <tr className="border-t border-line">
              <th className="px-4 py-2 font-medium">Item</th>
              <th className="px-4 py-2 font-medium">Applied to</th>
              <th className="px-4 py-2 font-medium">Date</th>
              <th className="px-4 py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {paged.rows.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td className="px-4 py-2">
                  <Link href={row.href} className="inline-flex items-center gap-2 font-semibold hover:text-copper">
                    {row.kind === "invoice" ? <Receipt className="h-4 w-4 text-stone-500" /> : <Wallet className="h-4 w-4 text-stone-500" />}
                    {row.label}
                  </Link>
                </td>
                <td className="px-4 py-2">{row.appliedTo}</td>
                <td className="px-4 py-2">{formatWhen(new Date(row.date))}</td>
                <td className={`px-4 py-2 text-right tabular-nums ${row.amountCents < 0 ? "text-moss" : ""}`}>{money(row.amountCents)}</td>
              </tr>
            ))}
            {paged.rows.length === 0 ? (
              <tr className="border-t border-line">
                <td colSpan={4} className="px-4 py-4 text-stone-500">
                  No invoices or payments yet.
                </td>
              </tr>
            ) : null}
            <tr className="border-t border-line">
              <td colSpan={3} className="px-4 py-2 text-right text-sm font-semibold">
                Current balance
              </td>
              <td className="px-4 py-2 text-right text-sm font-semibold tabular-nums">{money(balanceCents)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul className="md:hidden">
        {paged.rows.map((row) => (
          <li key={row.id} className="border-t border-line px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <Link href={row.href} className="inline-flex items-center gap-2 font-semibold">
                {row.kind === "invoice" ? <Receipt className="h-4 w-4 text-stone-500" /> : <Wallet className="h-4 w-4 text-stone-500" />}
                {row.label}
              </Link>
              <span className={`tabular-nums ${row.amountCents < 0 ? "text-moss" : ""}`}>{money(row.amountCents)}</span>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              {row.appliedTo} · {formatWhen(new Date(row.date))}
            </p>
          </li>
        ))}
        {paged.rows.length === 0 ? <li className="border-t border-line px-4 py-4 text-sm text-stone-500">No invoices or payments yet.</li> : null}
        <li className="flex items-center justify-between border-t border-line px-4 py-3 text-sm font-semibold">
          <span>Current balance</span>
          <span>{money(balanceCents)}</span>
        </li>
      </ul>
      <ClientCardPager page={paged.page} pages={paged.pages} start={paged.start} end={paged.end} total={paged.total} noun="items" onPage={setPage} />
      <div className="border-t border-line px-4 py-3 text-sm">
        <p className="font-semibold">Payment methods</p>
        <p className="mt-1 text-stone-600">
          {allowCardPayments
            ? "This client can pay by card when Stripe is connected, plus the cash, check, and other methods in payment settings."
            : "Card payments are turned off for this client. Cash, check, and the other methods in payment settings still apply."}
        </p>
        <Link className="mt-2 inline-block text-copper" href="/settings">
          Payment settings
        </Link>
      </div>
    </section>
  );
}
