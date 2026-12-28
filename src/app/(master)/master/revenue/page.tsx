import { PageHeader } from "@/components/page-header";
import { PlatformFeeForm } from "@/components/platform-fee-form";
import { getPlatformSettings } from "@/server/platform-settings";
import { RevenueFilters } from "@/components/revenue-filters";
import { formatPercent, money } from "@/lib/format";
import { getMasterRevenueReport, type RevenuePeriod } from "@/server/revenue";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Revenue & Accounting" };

export default async function MasterRevenuePage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string; companyId?: string }>;
}) {
  const viewer = await requireMasterViewer("revenue");
  const params = await searchParams;
  const report = await getMasterRevenueReport(viewer, {
    period: (params.period as RevenuePeriod) || "month",
    from: params.from,
    to: params.to,
    companyId: params.companyId,
  });
  const feeSettings = await getPlatformSettings();
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Worqtra platform"
        title="Revenue & Accounting"
        description="SaaS subscription revenue plus work order client pricing, vendor contract payouts, and Worqtra net margin."
      />
      <PlatformFeeForm feeBps={feeSettings.invoicePlatformFeeBps} flatCents={feeSettings.invoicePlatformFeeFlatCents} canEdit={Boolean(viewer.isMasterOwner)} />
      <div className="rounded-2xl border border-line bg-paper p-4">
        <p className="text-xs uppercase tracking-wide text-stone-500">Platform invoice fees collected</p>
        <p className="font-serif text-3xl">{money(report.platformFeesCollectedCents)}</p>
      </div>
      <section className="space-y-4">
        <h2 className="font-serif text-2xl">SaaS subscription revenue</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            ["Active MRR", money(report.saas.mrrCents)],
            ["Projected ARR", money(report.saas.arrCents)],
            ["Paying companies", String(report.saas.payingCompanies)],
            ["Comped ($0/mo)", String(report.saas.compedCompanies)],
            ["Suspended / Past due", String(report.saas.suspendedOrPastDue)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-line bg-paper p-4">
              <p className="text-xs uppercase tracking-wide text-stone-500">{label}</p>
              <p className="font-serif text-3xl">{value}</p>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Tier</th>
                <th className="px-4 py-3">Companies</th>
                <th className="px-4 py-3">Gross MRR</th>
                <th className="px-4 py-3">Promo impact</th>
                <th className="px-4 py-3">Net MRR</th>
              </tr>
            </thead>
            <tbody>
              {report.saas.tiers.map((tier) => (
                <tr key={tier.plan} className="border-t border-line">
                  <td className="px-4 py-3">
                    {tier.name} · {money(tier.priceCents)}/mo
                  </td>
                  <td className="px-4 py-3">{tier.companyCount}</td>
                  <td className="px-4 py-3">{money(tier.grossMrrCents)}</td>
                  <td className="px-4 py-3">{money(tier.promoDiscountCents)}</td>
                  <td className="px-4 py-3">{money(tier.netMrrCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Billing</th>
                <th className="px-4 py-3">Promo / comped</th>
                <th className="px-4 py-3">Monthly charge</th>
              </tr>
            </thead>
            <tbody>
              {report.saas.companies.map((company) => (
                <tr key={company.id} className="border-t border-line">
                  <td className="px-4 py-3">{company.name}</td>
                  <td className="px-4 py-3">{company.plan}</td>
                  <td className="px-4 py-3">{company.subscriptionStatus}</td>
                  <td className="px-4 py-3">{company.comped ? "Comped · $0/mo" : company.billingLabel}</td>
                  <td className="px-4 py-3">{money(company.monthlyCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="font-serif text-2xl">Work order accounting</h2>
        <RevenueFilters
          period={report.range.period}
          from={report.range.period === "all" ? "" : report.range.from}
          to={report.range.period === "all" ? "" : report.range.to}
          companyId={params.companyId ?? ""}
          companies={report.companies}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Client / Proposal revenue", money(report.work.clientRevenueCents)],
            ["Vendor contract payouts", money(report.work.vendorPayoutCents)],
            ["Net work order margin", `${money(report.work.marginCents)} · ${formatPercent(report.work.marginPercent)}`],
            ["Work orders", String(report.work.count)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-line bg-paper p-4">
              <p className="text-xs uppercase tracking-wide text-stone-500">{label}</p>
              <p className="font-serif text-3xl">{value}</p>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Today</th>
                <th className="px-4 py-3">This week</th>
                <th className="px-4 py-3">This month</th>
                <th className="px-4 py-3">Selected period</th>
              </tr>
            </thead>
            <tbody>
              {report.vendors.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-stone-500" colSpan={5}>
                    No assigned work orders yet.
                  </td>
                </tr>
              ) : (
                report.vendors.map((vendor) => (
                  <tr key={vendor.companyId} className="border-t border-line align-top">
                    <td className="px-4 py-3 font-medium">{vendor.name}</td>
                    {[vendor.today, vendor.week, vendor.month, vendor.period].map((bucket, index) => (
                      <td key={index} className="px-4 py-3">
                        <p>{bucket.count} orders</p>
                        <p>Vendor {money(bucket.vendorCents)}</p>
                        <p>Client {money(bucket.clientCents)}</p>
                        <p>Margin {money(bucket.marginCents)}</p>
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
