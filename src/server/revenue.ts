import { prisma } from "@/lib/db";
import { billedMonthlyCents, billingLabel, promoIsActive } from "@/lib/billing";
import { dateKeyInRange, monthRange, todayKey, weekRange } from "@/lib/dates";
import { assertMasterAbility, type Viewer } from "@/lib/guards";
import { PLANS, monthlyCents, type PlanId } from "@/lib/plans";
import { marginPercent } from "@/lib/opportunity-pricing";

function assertMaster(viewer: Viewer) {
  assertMasterAbility(viewer, "revenue");
}

export type RevenuePeriod = "today" | "week" | "month" | "all" | "custom";

export type RevenueFilters = {
  period?: RevenuePeriod;
  from?: string;
  to?: string;
  companyId?: string;
};

function selectedRange(filters: RevenueFilters, now = new Date()) {
  const today = todayKey(now);
  const period = filters.period ?? "month";
  if (period === "today") return { period, from: today, to: today };
  if (period === "week") return { period, ...weekRange(today) };
  if (period === "month") return { period, ...monthRange(today) };
  if (period === "custom") {
    const from = filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from) ? filters.from : today;
    const to = filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to) ? filters.to : today;
    return { period, from: from <= to ? from : to, to: from <= to ? to : from };
  }
  return { period: "all" as const, from: "0000-01-01", to: "9999-12-31" };
}

function inSelectedPeriod(acceptedAt: Date | null, range: { from: string; to: string; period: RevenuePeriod }) {
  if (!acceptedAt) return false;
  if (range.period === "all") return true;
  return dateKeyInRange(todayKey(acceptedAt), range.from, range.to);
}

type WorkRow = {
  id: string;
  workOrderNumber: string;
  title: string;
  acceptedAt: Date | null;
  acceptedCompanyId: string | null;
  clientPriceCents: number | null;
  payoutCents: number | null;
  acceptedCompany: { id: string; name: string } | null;
  linkedJob: { status: string } | null;
};

function emptyBucket() {
  return { count: 0, vendorCents: 0, clientCents: 0, marginCents: 0 };
}

function addWork(bucket: ReturnType<typeof emptyBucket>, row: WorkRow) {
  bucket.count += 1;
  bucket.vendorCents += row.payoutCents ?? 0;
  bucket.clientCents += row.clientPriceCents ?? 0;
  bucket.marginCents += (row.clientPriceCents ?? 0) - (row.payoutCents ?? 0);
}

function csvCell(value: string | number) {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export async function getMasterRevenueReport(viewer: Viewer, filters: RevenueFilters = {}) {
  assertMaster(viewer);
  const range = selectedRange(filters);
  const today = todayKey();
  const week = weekRange(today);
  const month = monthRange(today);
  const companies = await prisma.company.findMany({ orderBy: { name: "asc" } });
  const saasCompanies = companies.map((company) => {
    const gross = monthlyCents(company.plan);
    const net = billedMonthlyCents(company);
    const paying = company.subscriptionStatus === "ACTIVE" && !company.comped && net > 0;
    return {
      id: company.id,
      name: company.name,
      plan: company.plan,
      status: company.status,
      subscriptionStatus: company.subscriptionStatus,
      comped: company.comped,
      promoActive: promoIsActive(company),
      promoPercentOff: company.promoPercentOff,
      billingLabel: billingLabel(company),
      grossMonthlyCents: company.subscriptionStatus === "ACTIVE" ? gross : 0,
      monthlyCents: company.subscriptionStatus === "ACTIVE" ? net : 0,
      paying,
    };
  });
  const mrrCents = saasCompanies.reduce((sum, company) => sum + company.monthlyCents, 0);
  const payingCompanies = saasCompanies.filter((company) => company.paying).length;
  const compedCompanies = saasCompanies.filter((company) => company.comped).length;
  const suspendedOrPastDue = saasCompanies.filter((company) => company.status === "SUSPENDED" || company.subscriptionStatus === "PAST_DUE").length;
  const tiers = (Object.keys(PLANS) as PlanId[]).map((plan) => {
    const rows = saasCompanies.filter((company) => company.plan === plan && company.subscriptionStatus === "ACTIVE");
    const grossMrrCents = rows.reduce((sum, company) => sum + company.grossMonthlyCents, 0);
    const netMrrCents = rows.reduce((sum, company) => sum + company.monthlyCents, 0);
    return {
      plan,
      name: PLANS[plan].name,
      priceCents: PLANS[plan].baseCents,
      companyCount: rows.length,
      grossMrrCents,
      promoDiscountCents: Math.max(0, grossMrrCents - netMrrCents),
      netMrrCents,
    };
  });

  const workOrders = await prisma.workOpportunity.findMany({
    where: {
      status: "ACCEPTED",
      acceptedCompanyId: filters.companyId || undefined,
    },
    include: {
      acceptedCompany: { select: { id: true, name: true } },
      linkedJob: { select: { status: true } },
    },
    orderBy: { acceptedAt: "desc" },
  });

  const selected = emptyBucket();
  const vendors = new Map<
    string,
    {
      companyId: string;
      name: string;
      today: ReturnType<typeof emptyBucket>;
      week: ReturnType<typeof emptyBucket>;
      month: ReturnType<typeof emptyBucket>;
      period: ReturnType<typeof emptyBucket>;
    }
  >();

  for (const row of workOrders) {
    if (!row.acceptedCompanyId || !row.acceptedCompany) continue;
    const vendor =
      vendors.get(row.acceptedCompanyId) ??
      {
        companyId: row.acceptedCompanyId,
        name: row.acceptedCompany.name,
        today: emptyBucket(),
        week: emptyBucket(),
        month: emptyBucket(),
        period: emptyBucket(),
      };
    vendors.set(row.acceptedCompanyId, vendor);
    if (row.acceptedAt && dateKeyInRange(todayKey(row.acceptedAt), today, today)) addWork(vendor.today, row);
    if (row.acceptedAt && dateKeyInRange(todayKey(row.acceptedAt), week.from, week.to)) addWork(vendor.week, row);
    if (row.acceptedAt && dateKeyInRange(todayKey(row.acceptedAt), month.from, month.to)) addWork(vendor.month, row);
    if (inSelectedPeriod(row.acceptedAt, range)) {
      addWork(vendor.period, row);
      addWork(selected, row);
    }
  }

  const feeRows = await prisma.payment.aggregate({
    where: { platformFeeCents: { not: null } },
    _sum: { platformFeeCents: true },
  });
  const vendorRows = [...vendors.values()].sort((a, b) => a.name.localeCompare(b.name));
  const selectedOrders = workOrders.filter((row) => inSelectedPeriod(row.acceptedAt, range));
  return {
    range,
    saas: {
      mrrCents,
      arrCents: mrrCents * 12,
      payingCompanies,
      compedCompanies,
      suspendedOrPastDue,
      tiers,
      companies: saasCompanies,
    },
    work: {
      clientRevenueCents: selected.clientCents,
      vendorPayoutCents: selected.vendorCents,
      marginCents: selected.marginCents,
      marginPercent: marginPercent(selected.clientCents, selected.vendorCents),
      count: selected.count,
      orders: selectedOrders.map((row) => ({
        id: row.id,
        workOrderNumber: row.workOrderNumber,
        title: row.title,
        companyName: row.acceptedCompany?.name ?? "",
        acceptedAt: row.acceptedAt,
        clientPriceCents: row.clientPriceCents ?? 0,
        payoutCents: row.payoutCents ?? 0,
        marginCents: (row.clientPriceCents ?? 0) - (row.payoutCents ?? 0),
        jobStatus: row.linkedJob?.status ?? "",
      })),
    },
    vendors: vendorRows,
    companies: companies.map((company) => ({ id: company.id, name: company.name })),
    platformFeesCollectedCents: feeRows._sum.platformFeeCents ?? 0,
  };
}

export async function exportMasterRevenueCsv(viewer: Viewer, filters: RevenueFilters = {}) {
  const report = await getMasterRevenueReport(viewer, filters);
  const lines = [
    ["Section", "Name", "Plan", "Status", "Gross MRR", "Net MRR", "Work orders", "Vendor earnings", "Client revenue", "Net margin"].map(csvCell).join(","),
    ["SaaS", "Active MRR", "", "", "", (report.saas.mrrCents / 100).toFixed(2), "", "", "", ""].map(csvCell).join(","),
    ["Fees", "Platform invoice fees collected", "", "", "", (report.platformFeesCollectedCents / 100).toFixed(2), "", "", "", ""].map(csvCell).join(","),
    ["SaaS", "Projected ARR", "", "", "", (report.saas.arrCents / 100).toFixed(2), "", "", "", ""].map(csvCell).join(","),
    ...report.saas.tiers.map((tier) =>
      ["Tier", tier.name, tier.plan, "", (tier.grossMrrCents / 100).toFixed(2), (tier.netMrrCents / 100).toFixed(2), String(tier.companyCount), "", "", ""].map(csvCell).join(","),
    ),
    ...report.saas.companies.map((company) =>
      ["Company", company.name, company.plan, company.subscriptionStatus, (company.grossMonthlyCents / 100).toFixed(2), (company.monthlyCents / 100).toFixed(2), "", "", "", ""].map(csvCell).join(","),
    ),
    ...report.work.orders.map((order) =>
      [
        "Work order",
        `${order.workOrderNumber} ${order.title}`,
        order.companyName,
        order.jobStatus,
        "",
        "",
        "1",
        (order.payoutCents / 100).toFixed(2),
        (order.clientPriceCents / 100).toFixed(2),
        (order.marginCents / 100).toFixed(2),
      ]
        .map(csvCell)
        .join(","),
    ),
    ...report.vendors.map((vendor) =>
      [
        "Vendor period",
        vendor.name,
        "",
        "",
        "",
        "",
        String(vendor.period.count),
        (vendor.period.vendorCents / 100).toFixed(2),
        (vendor.period.clientCents / 100).toFixed(2),
        (vendor.period.marginCents / 100).toFixed(2),
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  return lines.join("\n");
}
