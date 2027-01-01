import type { Company, SubscriptionEvent } from "@prisma/client";
import { prisma } from "@/lib/db";
import { billedMonthlyCents } from "@/lib/billing";
import { monthRange, todayKey } from "@/lib/dates";
import { assertMasterAbility, type Viewer } from "@/lib/guards";
import { PLANS, type PlanId } from "@/lib/plans";

export type MetricsRange = { from: string; to: string };

function paying(company: Pick<Company, "subscriptionStatus" | "comped" | "plan" | "promoPercentOff" | "promoDiscountType" | "promoAmountOffCents" | "promoDurationType" | "promoDurationMonths" | "promoEndsAt" | "promoRevokedAt">) {
  return company.subscriptionStatus === "ACTIVE" && !company.comped && billedMonthlyCents(company) > 0;
}

function churnedNow(company: Pick<Company, "status" | "subscriptionStatus">) {
  return company.subscriptionStatus === "CANCELED" || company.subscriptionStatus === "PAST_DUE" || company.status === "SUSPENDED";
}

function inRange(date: Date, range: MetricsRange) {
  const key = todayKey(date);
  return key >= range.from && key <= range.to;
}

function monthKeys(end = todayKey()) {
  const keys: string[] = [];
  let year = Number(end.slice(0, 4));
  let month = Number(end.slice(5, 7));
  for (let i = 0; i < 12; i += 1) {
    keys.unshift(`${year}-${String(month).padStart(2, "0")}`);
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  return keys;
}

function amountAt(events: SubscriptionEvent[], companyId: string, at: Date) {
  const prior = events.filter((event) => event.companyId === companyId && event.at.getTime() <= at.getTime());
  const last = prior[prior.length - 1];
  if (!last || last.type === "CANCELLED" || last.type === "COMPED") return 0;
  return last.amountCents;
}

export async function ensureSubscriptionBackfill() {
  const companies = await prisma.company.findMany();
  const existing = await prisma.subscriptionEvent.findMany({ select: { companyId: true }, distinct: ["companyId"] });
  const seen = new Set(existing.map((row) => row.companyId));
  for (const company of companies) {
    if (seen.has(company.id)) continue;
    await prisma.subscriptionEvent.create({
      data: {
        companyId: company.id,
        type: company.comped ? "COMPED" : "CREATED",
        newPlan: company.plan,
        amountCents: company.comped || !paying(company) ? 0 : billedMonthlyCents(company),
        at: company.createdAt,
      },
    });
  }
  const blanks = await prisma.subscriptionEvent.findMany({ where: { amountCents: 0, type: { in: ["CREATED", "REACTIVATED", "UPGRADED", "DOWNGRADED"] } } });
  for (const event of blanks) {
    const company = companies.find((row) => row.id === event.companyId);
    if (!company || !paying(company)) continue;
    await prisma.subscriptionEvent.update({ where: { id: event.id }, data: { amountCents: billedMonthlyCents(company) } });
  }
}

export async function getMasterMetrics(viewer: Viewer, range: MetricsRange) {
  assertMasterAbility(viewer, "metrics");
  await ensureSubscriptionBackfill();
  const companies = await prisma.company.findMany({ orderBy: { name: "asc" } });
  const events = await prisma.subscriptionEvent.findMany({ orderBy: { at: "asc" } });
  const payingCompanies = companies.filter(paying);
  const mrrCents = payingCompanies.reduce((sum, company) => sum + billedMonthlyCents(company), 0);
  const compedCompanies = companies.filter((company) => company.comped).length;
  const trialingFree = companies.filter((company) => !company.comped && !paying(company) && company.subscriptionStatus !== "CANCELED").length;
  const newPaying = companies.filter((company) => paying(company) && inRange(company.createdAt, range)).length;
  const churnEvents = events.filter((event) => event.type === "CANCELLED" && inRange(event.at, range));
  const churnedIds = new Set(churnEvents.map((event) => event.companyId));
  for (const company of companies) {
    if (churnedNow(company) && inRange(company.updatedAt, range)) churnedIds.add(company.id);
  }
  const churnedCompanies = churnedIds.size;
  const startPaying = Math.max(payingCompanies.length + churnedCompanies - newPaying, 0);
  const logoChurn = startPaying ? churnedCompanies / startPaying : 0;
  const churnedMrr = [...churnedIds].reduce((sum, id) => {
    const event = [...events].reverse().find((row) => row.companyId === id && row.amountCents > 0);
    return sum + (event?.amountCents ?? 0);
  }, 0);
  const startMrr = mrrCents + churnedMrr;
  const revenueChurn = startMrr ? churnedMrr / startMrr : 0;
  const signedUp = companies.filter((company) => inRange(company.createdAt, range));
  const converted = signedUp.filter(paying).length;
  const conversion = signedUp.length ? converted / signedUp.length : 0;
  const arpaCents = payingCompanies.length ? Math.round(mrrCents / payingCompanies.length) : 0;
  const planMix = (Object.keys(PLANS) as PlanId[]).map((plan) => ({
    plan,
    name: PLANS[plan].name,
    companies: payingCompanies.filter((company) => company.plan === plan).length,
    mrrCents: payingCompanies.filter((company) => company.plan === plan).reduce((sum, company) => sum + billedMonthlyCents(company), 0),
  }));
  const trend = monthKeys(range.to).map((month) => {
    const end = new Date(`${monthRange(`${month}-01`).to}T23:59:59Z`);
    const start = new Date(`${month}-01T00:00:00Z`);
    let mrr = 0;
    let added = 0;
    let expansion = 0;
    let churn = 0;
    for (const company of companies) {
      mrr += amountAt(events, company.id, end);
    }
    for (const event of events.filter((row) => row.at >= start && row.at <= end)) {
      if (event.type === "CREATED" || event.type === "REACTIVATED") added += event.amountCents;
      if (event.type === "UPGRADED") expansion += Math.max(0, event.amountCents - amountAt(events, event.companyId, new Date(event.at.getTime() - 1)));
      if (event.type === "CANCELLED") churn += event.amountCents;
    }
    return { month, mrrCents: mrr, newCents: added, expansionCents: expansion, churnCents: churn };
  });
  return {
    range,
    mrrCents,
    arrCents: mrrCents * 12,
    payingCompanies: payingCompanies.length,
    compedCompanies,
    trialingFree,
    newPaying,
    churnedCompanies,
    logoChurn,
    revenueChurn,
    conversion,
    arpaCents,
    planMix,
    trend,
    companies: companies.map((company) => ({
      name: company.name,
      plan: company.plan,
      status: company.subscriptionStatus,
      access: company.status,
      comped: company.comped,
      monthlyCents: paying(company) ? billedMonthlyCents(company) : 0,
    })),
  };
}

export async function exportMasterMetricsCsv(viewer: Viewer, range: MetricsRange) {
  const report = await getMasterMetrics(viewer, range);
  const lines = [
    ["Metric", "Value"].join(","),
    ["MRR", (report.mrrCents / 100).toFixed(2)].join(","),
    ["ARR", (report.arrCents / 100).toFixed(2)].join(","),
    ["Paying companies", report.payingCompanies].join(","),
    ["Comped companies", report.compedCompanies].join(","),
    ["Trialing or free", report.trialingFree].join(","),
    ["New paying", report.newPaying].join(","),
    ["Churned companies", report.churnedCompanies].join(","),
    ["Logo churn", report.logoChurn.toFixed(4)].join(","),
    ["Revenue churn", report.revenueChurn.toFixed(4)].join(","),
    ["Signup to paid", report.conversion.toFixed(4)].join(","),
    ["ARPA", (report.arpaCents / 100).toFixed(2)].join(","),
    "",
    ["Company", "Plan", "Subscription", "Access", "Comped", "Monthly"].join(","),
    ...report.companies.map((company) =>
      [company.name, company.plan, company.status, company.access, company.comped ? "yes" : "no", (company.monthlyCents / 100).toFixed(2)]
        .map((value) => `"${String(value).replaceAll('"', '""')}"`)
        .join(","),
    ),
  ];
  return lines.join("\n");
}

export function defaultMetricsRange(from?: string, to?: string): MetricsRange {
  const today = todayKey();
  const month = monthRange(today);
  const start = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : month.from;
  const end = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : today;
  return start <= end ? { from: start, to: end } : { from: end, to: start };
}
