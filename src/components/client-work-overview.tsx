"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, ClipboardList, FileText, Plus, Receipt } from "lucide-react";
import { ClientCardPager } from "@/components/client-card-pager";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CLIENT_CARD_PAGE_SIZE, filterWorkOverview, pageSlice, type WorkItem, type WorkKind } from "@/lib/client-work";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";

const KIND_META: { id: WorkKind; label: string; icon: typeof FileText }[] = [
  { id: "request", label: "Requests", icon: ClipboardList },
  { id: "quote", label: "Quotes", icon: FileText },
  { id: "job", label: "Jobs", icon: Briefcase },
  { id: "invoice", label: "Invoices", icon: Receipt },
];

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "ALL", label: "All" },
  { value: "ARCHIVED", label: "Archived" },
  { value: "NEW", label: "New" },
  { value: "DRAFT", label: "Draft" },
  { value: "AWAITING", label: "Awaiting response" },
  { value: "APPROVED", label: "Approved" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "OVERDUE", label: "Past due" },
  { value: "PAID", label: "Paid" },
];

function KindIcon({ kind }: { kind: WorkKind }) {
  const Icon = KIND_META.find((item) => item.id === kind)?.icon ?? FileText;
  return <Icon className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" />;
}

export function ClientWorkOverview({
  clientId,
  items,
  properties,
  showMoney,
  canCreate,
}: {
  clientId: string;
  items: WorkItem[];
  properties: { id: string; line1: string }[];
  showMoney: boolean;
  canCreate: boolean;
}) {
  const router = useRouter();
  const [propertyId, setPropertyId] = useState("ALL");
  const [status, setStatus] = useState("ACTIVE");
  const [kinds, setKinds] = useState<WorkKind[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [menuOpen, setMenuOpen] = useState(false);

  const filtered = useMemo(
    () => filterWorkOverview(items, { propertyId, status, kinds, query }),
    [items, propertyId, status, kinds, query],
  );
  const paged = pageSlice(filtered, page, CLIENT_CARD_PAGE_SIZE);

  function toggleKind(kind: WorkKind) {
    setKinds((current) => (current.includes(kind) ? current.filter((item) => item !== kind) : [...current, kind]));
    setPage(1);
  }

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <h2 className="text-sm font-semibold">Work overview</h2>
        {canCreate ? (
          <div className="relative">
            <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label="New work" onClick={() => setMenuOpen((open) => !open)}>
              <Plus className="h-4 w-4" />
            </Button>
            {menuOpen ? (
              <div className="absolute right-0 z-10 mt-1 w-40 rounded-xl border border-line bg-white p-2 text-sm shadow-sm">
                <Link className="block rounded-lg px-2 py-1 hover:bg-sand" href={`/requests/new?client=${clientId}`}>
                  New request
                </Link>
                <Link className="block rounded-lg px-2 py-1 hover:bg-sand" href={`/estimates/new?client=${clientId}`}>
                  New quote
                </Link>
                <Link className="block rounded-lg px-2 py-1 hover:bg-sand" href={`/jobs/new?client=${clientId}`}>
                  New job
                </Link>
                <Link className="block rounded-lg px-2 py-1 hover:bg-sand" href={`/invoices/new?client=${clientId}`}>
                  New invoice
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2">
        <label className="flex items-center gap-1 rounded-full border border-line px-2 py-1 text-xs">
          <span className="text-stone-500">Property</span>
          <select
            className="bg-transparent text-xs outline-none"
            value={propertyId}
            onChange={(event) => {
              setPropertyId(event.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All</option>
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.line1}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1 rounded-full border border-line px-2 py-1 text-xs">
          <span className="text-stone-500">Status</span>
          <select
            className="bg-transparent text-xs outline-none"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {KIND_META.map((kind) => {
          const selected = kinds.includes(kind.id);
          const Icon = kind.icon;
          return (
            <button
              key={kind.id}
              type="button"
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${selected ? "border-copper bg-copper text-white" : "border-line bg-white"}`}
              onClick={() => toggleKind(kind.id)}
            >
              <Icon className="h-3.5 w-3.5" />
              {kind.label}
            </button>
          );
        })}
        {items.length > 10 ? (
          <Input
            className="ml-auto h-8 w-full max-w-[12rem] text-sm"
            placeholder="Search work"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        ) : null}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-stone-500">
            <tr className="border-t border-line">
              <th className="px-4 py-2 font-medium">Item</th>
              <th className="px-4 py-2 font-medium">Property</th>
              <th className="px-4 py-2 font-medium">Date</th>
              <th className="px-4 py-2 font-medium">Status</th>
              {showMoney ? <th className="px-4 py-2 text-right font-medium">Amount</th> : null}
            </tr>
          </thead>
          <tbody>
            {paged.rows.map((item) => (
              <tr
                key={`${item.kind}-${item.id}`}
                className="cursor-pointer border-t border-line hover:bg-sand"
                onClick={() => router.push(item.href)}
              >
                <td className="px-4 py-2">
                  <div className="flex items-start gap-2">
                    <KindIcon kind={item.kind} />
                    <div className="min-w-0">
                      <Link href={item.href} className="font-semibold hover:text-copper">
                        {item.label}
                      </Link>
                      {item.title ? <p className="text-xs text-stone-500">{item.title}</p> : null}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-2">{item.propertyStreet || "—"}</td>
                <td className="px-4 py-2">
                  <p className="text-xs text-stone-500">{item.dateLabel}</p>
                  <p>{formatWhen(new Date(item.date))}</p>
                </td>
                <td className="px-4 py-2">
                  <StatusBadge status={item.status} />
                </td>
                {showMoney ? (
                  <td className="px-4 py-2 text-right tabular-nums">
                    {item.kind === "invoice" ? (
                      <>
                        <p>Total {money(item.amountCents ?? 0)}</p>
                        <p className="text-xs text-stone-500">Balance {money(item.balanceCents ?? 0)}</p>
                      </>
                    ) : item.amountCents == null ? (
                      ""
                    ) : (
                      money(item.amountCents)
                    )}
                  </td>
                ) : null}
              </tr>
            ))}
            {paged.rows.length === 0 ? (
              <tr className="border-t border-line">
                <td colSpan={showMoney ? 5 : 4} className="px-4 py-4 text-stone-500">
                  No work matches these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <ul className="md:hidden">
        {paged.rows.map((item) => (
          <li key={`${item.kind}-${item.id}`} className="border-t border-line">
            <Link href={item.href} className="block px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2">
                  <KindIcon kind={item.kind} />
                  <div className="min-w-0">
                    <p className="font-semibold">{item.label}</p>
                    {item.title ? <p className="text-xs text-stone-500">{item.title}</p> : null}
                    <p className="text-xs text-stone-500">{item.propertyStreet || "—"}</p>
                  </div>
                </div>
                <StatusBadge status={item.status} />
              </div>
              <div className="mt-2 flex items-end justify-between gap-2 text-xs text-stone-500">
                <span>
                  {item.dateLabel} {formatWhen(new Date(item.date))}
                </span>
                {showMoney && item.kind === "invoice" ? (
                  <span className="text-right text-ink">
                    Total {money(item.amountCents ?? 0)}
                    <span className="block text-stone-500">Balance {money(item.balanceCents ?? 0)}</span>
                  </span>
                ) : showMoney && item.amountCents != null ? (
                  <span className="text-ink">{money(item.amountCents)}</span>
                ) : null}
              </div>
            </Link>
          </li>
        ))}
        {paged.rows.length === 0 ? <li className="border-t border-line px-4 py-4 text-sm text-stone-500">No work matches these filters.</li> : null}
      </ul>

      <ClientCardPager page={paged.page} pages={paged.pages} start={paged.start} end={paged.end} total={paged.total} noun="items" onPage={setPage} />
    </section>
  );
}
