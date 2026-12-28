"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function RevenueFilters({
  period,
  from,
  to,
  companyId,
  companies,
}: {
  period: string;
  from: string;
  to: string;
  companyId: string;
  companies: { id: string; name: string }[];
}) {
  const router = useRouter();
  function go(next: Record<string, string>) {
    const params = new URLSearchParams({ period, from, to, companyId, ...next });
    router.push(`/master/revenue?${params.toString()}`);
  }
  const exportHref = `/api/master/revenue/export?${new URLSearchParams({ period, from, to, companyId }).toString()}`;
  return (
    <div className="mb-6 space-y-3 rounded-2xl border border-line bg-paper p-4">
      <div className="flex flex-wrap gap-2">
        {[
          ["today", "Today"],
          ["week", "This Week"],
          ["month", "This Month"],
          ["all", "All Time"],
          ["custom", "Custom Range"],
        ].map(([value, label]) => (
          <Button key={value} type="button" size="sm" variant={period === value ? "default" : "outline"} onClick={() => go({ period: value })}>
            {label}
          </Button>
        ))}
        <Button asChild size="sm" variant="outline">
          <a href={exportHref}>Export CSV</a>
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Input type="date" value={from} onChange={(event) => go({ period: "custom", from: event.target.value })} />
        <Input type="date" value={to} onChange={(event) => go({ period: "custom", to: event.target.value })} />
        <select value={companyId} onChange={(event) => go({ companyId: event.target.value })} className="h-10 rounded-lg border border-line px-3 text-sm">
          <option value="">All vendor companies</option>
          {companies.map((company) => (
            <option key={company.id} value={company.id}>
              {company.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
