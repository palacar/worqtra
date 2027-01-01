import { prisma } from "@/lib/db";
import { accessRole, assertCompany, assertMasterAbility, AuthError, hasMasterAbility, type Viewer } from "@/lib/guards";
import { deliverEmail } from "@/lib/mail";
import { workOrderLink, workOrderNoticeEmail, workOrderOfferEmail } from "@/lib/work-order-email";
import { emailBaseUrl } from "@/server/url";
import { publicToken } from "@/lib/token";
import { normalizeCity, normalizeState, normalizeTrade, uniqueNormalized } from "@/lib/vendor";
import { dateKeyInRange, monthRange, todayKey, weekRange } from "@/lib/dates";
import { omitClientPrice } from "@/lib/opportunity-pricing";
import { nextNumber } from "@/server/numbers";
import { queuePropertyGeocode } from "@/server/geocode";
import { eligibleVendors } from "@/server/vendor";
import type { Plan, WorkPricingMode } from "@prisma/client";

function assertMaster(viewer: Viewer) {
  assertMasterAbility(viewer, "workOrders");
}

function masterOpportunityView<T extends { clientPriceCents?: number | null }>(viewer: Viewer, row: T) {
  if (hasMasterAbility(viewer, "clientPricing")) return row;
  const safe = omitClientPrice(row) as T & { netMarginCents?: number | null };
  if ("netMarginCents" in safe) delete safe.netMarginCents;
  return safe;
}

function assertOffice(viewer: Viewer) {
  const role = accessRole(viewer);
  if (role !== "ADMIN" && role !== "MANAGER") throw new AuthError("Only admins and managers can manage work opportunities.");
  return assertCompany(viewer);
}

async function expireOpenOpportunities() {
  await prisma.workOpportunity.updateMany({
    where: { status: "OPEN", expiresAt: { lte: new Date() } },
    data: { status: "EXPIRED" },
  });
}

async function nextWorkOrderNumber(custom?: string) {
  const wanted = custom?.trim();
  if (wanted) {
    const clash = await prisma.workOpportunity.findUnique({ where: { workOrderNumber: wanted } });
    if (clash) throw new AuthError("That work order number is already in use.");
    return wanted;
  }
  const latest = await prisma.workOpportunity.findMany({ select: { workOrderNumber: true } });
  let max = 1000;
  for (const row of latest) {
    const value = Number(row.workOrderNumber.replace(/\D/g, ""));
    if (Number.isFinite(value) && value > max) max = value;
  }
  return `WO-${max + 1}`;
}

async function companyMailTargets(companyId: string) {
  const admins = await prisma.user.findMany({
    where: { companyId, active: true, role: { in: ["ADMIN", "MANAGER"] } },
    select: { email: true },
  });
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { email: true, timezone: true } });
  const recipients = [...new Set([...admins.map((user) => user.email), company?.email].filter(Boolean))] as string[];
  return { recipients, timeZone: company?.timezone || "America/Chicago" };
}

async function notifyCompany(companyId: string, subject: string, body: string, opportunityId?: string) {
  try {
    const { recipients } = await companyMailTargets(companyId);
    const link = opportunityId ? workOrderLink(emailBaseUrl(), opportunityId) : "";
    const content = link
      ? workOrderNoticeEmail({ subject, message: body, link, buttonLabel: "Open work order" })
      : { html: `<p>${body.replaceAll("\n", "<br/>")}</p>`, text: body };
    for (const to of recipients) {
      await deliverEmail({
        to,
        subject,
        ...content,
        from: "Worqtra <notifications@worqtra.com>",
      });
    }
  } catch {
    // Missing SMTP or a delivery failure must never block dispatch.
  }
}

async function notifyWorkOrderOffer(companyId: string, opportunity: {
  id: string;
  title: string;
  description: string;
  trades: string[];
  propertyAddress: string;
  city: string;
  state: string;
  zip: string;
  payoutCents: number | null;
  pricingMode: string;
  expiresAt: Date;
  clientPriceCents?: number | null;
}) {
  try {
    const { recipients, timeZone } = await companyMailTargets(companyId);
    const content = workOrderOfferEmail(opportunity, { baseUrl: emailBaseUrl(), timeZone });
    for (const to of recipients) {
      await deliverEmail({
        to,
        subject: content.subject,
        html: content.html,
        text: content.text,
        from: "Worqtra <notifications@worqtra.com>",
      });
    }
  } catch {
    // Missing SMTP or a delivery failure must never block dispatch.
  }
}

export function liveJobBadge(job: {
  status: string;
  visits: { startsAt: Date; status: string }[];
  fieldCheckIns: { checkOutAt: Date | null }[];
} | null) {
  if (!job) return { label: "Not scheduled yet", detail: "" };
  if (job.status === "CANCELED") return { label: "Canceled", detail: "" };
  if (job.status === "COMPLETED") return { label: "Completed", detail: "" };
  const openCheckIn = job.fieldCheckIns.some((item) => !item.checkOutAt);
  if (job.status === "IN_PROGRESS" || openCheckIn) return { label: "In progress", detail: "" };
  const visit = job.visits.find((item) => item.status === "SCHEDULED") ?? job.visits[0];
  if (job.status === "SCHEDULED" || visit) {
    return {
      label: "Scheduled",
      detail: visit ? visit.startsAt.toLocaleString("en-US", { timeZone: "America/Chicago" }) : "",
    };
  }
  return { label: "Not scheduled yet", detail: "" };
}

async function ensureNetworkJob(companyId: string, createdById: string, opportunity: {
  title: string;
  description: string;
  propertyAddress: string;
  city: string;
  state: string;
  zip: string;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  workOrderNumber: string;
}) {
  let client = await prisma.client.findFirst({ where: { companyId, name: "Worqtra Network" } });
  if (!client) {
    client = await prisma.client.create({
      data: {
        companyId,
        name: "Worqtra Network",
        email: opportunity.contactEmail || "",
        phone: opportunity.contactPhone || "",
        notes: "Work orders dispatched by Worqtra.",
        portalToken: publicToken(),
      },
    });
  }
  let property = await prisma.property.findFirst({
    where: {
      companyId,
      clientId: client.id,
      line1: opportunity.propertyAddress,
      city: opportunity.city,
      postalCode: opportunity.zip,
    },
  });
  if (!property) {
    property = await prisma.property.create({
      data: {
        companyId,
        clientId: client.id,
        label: "Work order address",
        line1: opportunity.propertyAddress,
        city: opportunity.city,
        state: opportunity.state,
        postalCode: opportunity.zip,
      },
    });
    await queuePropertyGeocode(property.id);
  }
  return prisma.job.create({
    data: {
      companyId,
      clientId: client.id,
      propertyId: property.id,
      number: await nextNumber(companyId, "job"),
      title: `${opportunity.workOrderNumber} · ${opportunity.title}`,
      description: opportunity.description,
      status: "UNSCHEDULED",
      createdById,
      internalNote: `Worqtra work order ${opportunity.workOrderNumber}.`,
    },
  });
}

async function markJobCanceled(jobId: string | null, note: string) {
  if (!jobId) return;
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return;
  await prisma.job.update({
    where: { id: jobId },
    data: {
      status: "CANCELED",
      internalNote: [job.internalNote, note].filter(Boolean).join("\n"),
    },
  });
}

export async function createAndSendOpportunity(
  viewer: Viewer,
  input: {
    title: string;
    workOrderNumber?: string;
    description: string;
    trades: string[];
    propertyAddress: string;
    city: string;
    state: string;
    zip: string;
    contactName?: string;
    contactPhone?: string;
    contactEmail?: string;
    pricingMode: WorkPricingMode;
    payoutCents?: number | null;
    clientPriceCents?: number | null;
    dueDate?: string | null;
    acceptWindowMinutes: number;
    targetMode: "ALL" | "SELECTED";
    companyIds?: string[];
    filterState?: string;
    filterCity?: string;
    filterPlan?: Plan | "";
  },
) {
  assertMaster(viewer);
  const title = input.title.trim();
  if (!title) throw new AuthError("Add a work order title.");
  if (!input.propertyAddress.trim() || !input.city.trim() || !normalizeState(input.state) || !input.zip.trim()) {
    throw new AuthError("Add the property address, city, state, and ZIP.");
  }
  if (input.acceptWindowMinutes < 1) throw new AuthError("Set an accept timer.");
  if (input.pricingMode === "FIXED_PAYOUT" && (!input.payoutCents || input.payoutCents < 1)) {
    throw new AuthError("Enter a vendor contract price.");
  }
  if (input.clientPriceCents != null && input.clientPriceCents < 0) {
    throw new AuthError("Client / proposal price cannot be negative.");
  }
  if (input.clientPriceCents != null && !hasMasterAbility(viewer, "clientPricing")) {
    throw new AuthError("You cannot set the client / proposal price.");
  }
  const trades = uniqueNormalized(input.trades, normalizeTrade);
  const selected =
    input.targetMode === "SELECTED"
      ? await prisma.company.findMany({ where: { id: { in: input.companyIds ?? [] } } })
      : await eligibleVendors(viewer, {
          state: input.filterState,
          city: input.filterCity,
          trades,
          plan: input.filterPlan,
        });
  if (selected.length === 0) {
    throw new AuthError(input.targetMode === "SELECTED" ? "Choose at least one company." : "No approved vendors match those filters.");
  }
  const expiresAt = new Date(Date.now() + input.acceptWindowMinutes * 60_000);
  const opportunity = await prisma.workOpportunity.create({
    data: {
      workOrderNumber: await nextWorkOrderNumber(input.workOrderNumber),
      title,
      description: input.description.trim(),
      trades,
      propertyAddress: input.propertyAddress.trim(),
      city: normalizeCity(input.city),
      state: normalizeState(input.state),
      zip: input.zip.trim(),
      contactName: input.contactName?.trim() || null,
      contactPhone: input.contactPhone?.trim() || null,
      contactEmail: input.contactEmail?.trim() || null,
      pricingMode: input.pricingMode,
      payoutCents: input.pricingMode === "FIXED_PAYOUT" ? input.payoutCents ?? null : input.payoutCents ?? null,
      clientPriceCents: hasMasterAbility(viewer, "clientPricing") ? input.clientPriceCents ?? null : null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      acceptWindowMinutes: input.acceptWindowMinutes,
      expiresAt,
      createdByUserId: viewer.userId,
      targets: { create: selected.map((company) => ({ companyId: company.id })) },
    },
  });
  for (const company of selected) {
    await notifyWorkOrderOffer(company.id, opportunity);
  }
  return opportunity;
}

export async function listMasterOpportunities(viewer: Viewer) {
  assertMaster(viewer);
  await expireOpenOpportunities();
  const rows = await prisma.workOpportunity.findMany({
    include: { acceptedCompany: { select: { id: true, name: true } }, _count: { select: { targets: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => masterOpportunityView(viewer, row));
}

export async function getMasterOpportunity(viewer: Viewer, id: string) {
  assertMaster(viewer);
  await expireOpenOpportunities();
  const opportunity = await prisma.workOpportunity.findUnique({
    where: { id },
    include: {
      acceptedCompany: { select: { id: true, name: true } },
      targets: { include: { company: { select: { id: true, name: true, plan: true } } }, orderBy: { sentAt: "asc" } },
      messages: { include: { sender: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      linkedJob: {
        include: {
          visits: { orderBy: { startsAt: "asc" } },
          fieldCheckIns: { select: { checkOutAt: true } },
        },
      },
    },
  });
  if (!opportunity) throw new AuthError("That work order was not found.");
  return masterOpportunityView(viewer, {
    ...opportunity,
    liveStatus: liveJobBadge(opportunity.linkedJob),
    netMarginCents:
      opportunity.clientPriceCents != null && opportunity.payoutCents != null
        ? opportunity.clientPriceCents - opportunity.payoutCents
        : null,
  });
}

export async function updateOpportunityPricing(
  viewer: Viewer,
  id: string,
  input: { clientPriceCents?: number | null; payoutCents?: number | null },
) {
  assertMaster(viewer);
  const opportunity = await prisma.workOpportunity.findUnique({ where: { id } });
  if (!opportunity) throw new AuthError("That work order was not found.");
  if (input.clientPriceCents != null && input.clientPriceCents < 0) throw new AuthError("Client / proposal price cannot be negative.");
  if (input.payoutCents != null && input.payoutCents < 0) throw new AuthError("Vendor contract price cannot be negative.");
  if (input.clientPriceCents !== undefined && !hasMasterAbility(viewer, "clientPricing")) {
    throw new AuthError("You cannot set the client / proposal price.");
  }
  const updated = await prisma.workOpportunity.update({
    where: { id },
    data: {
      clientPriceCents: input.clientPriceCents === undefined ? opportunity.clientPriceCents : input.clientPriceCents,
      payoutCents: input.payoutCents === undefined ? opportunity.payoutCents : input.payoutCents,
    },
  });
  return masterOpportunityView(viewer, updated);
}

export async function cancelOpportunity(viewer: Viewer, id: string, reason?: string) {
  assertMaster(viewer);
  const opportunity = await prisma.workOpportunity.findUnique({ where: { id } });
  if (!opportunity) throw new AuthError("That work order was not found.");
  if (opportunity.status === "CANCELED") return opportunity;
  await markJobCanceled(opportunity.linkedJobId, `Canceled by Worqtra${reason?.trim() ? `: ${reason.trim()}` : "."}`);
  const updated = await prisma.workOpportunity.update({
    where: { id },
    data: { status: "CANCELED", canceledAt: new Date(), cancelReason: reason?.trim() || null },
  });
  if (opportunity.acceptedCompanyId) {
    await notifyCompany(opportunity.acceptedCompanyId, `Work order ${opportunity.workOrderNumber} canceled`, `Worqtra canceled ${opportunity.title}.`, opportunity.id);
  }
  return updated;
}

export async function reassignOpportunity(
  viewer: Viewer,
  id: string,
  input: { mode: "DIRECT" | "BROADCAST"; companyId?: string; acceptWindowMinutes?: number; filterState?: string; filterCity?: string; filterPlan?: Plan | ""; trades?: string[] },
) {
  assertMaster(viewer);
  await expireOpenOpportunities();
  const opportunity = await prisma.workOpportunity.findUnique({ where: { id } });
  if (!opportunity) throw new AuthError("That work order was not found.");
  if (opportunity.status === "CANCELED") throw new AuthError("Canceled work orders cannot be reassigned.");
  const previousCompanyId = opportunity.acceptedCompanyId;
  await markJobCanceled(opportunity.linkedJobId, `Reassigned by Worqtra.`);
  await prisma.workOpportunityTarget.updateMany({
    where: { opportunityId: id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (input.mode === "DIRECT") {
    if (!input.companyId) throw new AuthError("Choose a company.");
    const company = await prisma.company.findUnique({ where: { id: input.companyId } });
    if (!company) throw new AuthError("That company was not found.");
    const admin = await prisma.user.findFirst({ where: { companyId: company.id, role: "ADMIN", active: true } });
    if (!admin) throw new AuthError("That company has no admin.");
    const job = await ensureNetworkJob(company.id, admin.id, opportunity);
    await prisma.workOpportunityTarget.upsert({
      where: { opportunityId_companyId: { opportunityId: id, companyId: company.id } },
      update: { sentAt: new Date(), declinedAt: null, revokedAt: null },
      create: { opportunityId: id, companyId: company.id },
    });
    const updated = await prisma.workOpportunity.update({
      where: { id },
      data: {
        status: "ACCEPTED",
        acceptedCompanyId: company.id,
        acceptedAt: new Date(),
        linkedJobId: job.id,
        canceledAt: null,
        cancelReason: null,
      },
    });
    if (previousCompanyId && previousCompanyId !== company.id) {
      await notifyCompany(previousCompanyId, `Work order ${opportunity.workOrderNumber} reassigned`, `Worqtra reassigned ${opportunity.title}.`, opportunity.id);
    }
    await notifyCompany(company.id, `Work order ${opportunity.workOrderNumber} assigned`, `Worqtra assigned ${opportunity.title} to your company.`, opportunity.id);
    return updated;
  }
  const minutes = input.acceptWindowMinutes && input.acceptWindowMinutes > 0 ? input.acceptWindowMinutes : opportunity.acceptWindowMinutes;
  const pool = await eligibleVendors(viewer, {
    state: input.filterState,
    city: input.filterCity,
    trades: input.trades?.length ? input.trades : opportunity.trades,
    plan: input.filterPlan,
  });
  if (pool.length === 0) throw new AuthError("No approved vendors match those filters.");
  for (const company of pool) {
    await prisma.workOpportunityTarget.upsert({
      where: { opportunityId_companyId: { opportunityId: id, companyId: company.id } },
      update: { sentAt: new Date(), declinedAt: null, revokedAt: null },
      create: { opportunityId: id, companyId: company.id },
    });
    await notifyWorkOrderOffer(company.id, { ...opportunity, expiresAt: new Date(Date.now() + minutes * 60_000) });
  }
  if (previousCompanyId) {
    await notifyCompany(previousCompanyId, `Work order ${opportunity.workOrderNumber} reassigned`, `Worqtra pulled back ${opportunity.title}.`, opportunity.id);
  }
  return prisma.workOpportunity.update({
    where: { id },
    data: {
      status: "OPEN",
      acceptedCompanyId: null,
      acceptedAt: null,
      linkedJobId: null,
      expiresAt: new Date(Date.now() + minutes * 60_000),
      acceptWindowMinutes: minutes,
    },
  });
}

export async function listCompanyOpportunities(viewer: Viewer) {
  const companyId = assertOffice(viewer);
  await expireOpenOpportunities();
  const now = new Date();
  const targets = await prisma.workOpportunityTarget.findMany({
    where: { companyId, revokedAt: null },
    include: { opportunity: true },
    orderBy: { sentAt: "desc" },
  });
  const open = targets
    .filter((target) => !target.declinedAt && target.opportunity.status === "OPEN" && target.opportunity.expiresAt > now)
    .map((target) => omitClientPrice(target.opportunity));
  const accepted = await prisma.workOpportunity.findMany({
    where: { acceptedCompanyId: companyId },
    include: { linkedJob: { include: { visits: true, fieldCheckIns: { select: { checkOutAt: true } } } } },
    orderBy: { acceptedAt: "desc" },
  });
  return {
    open,
    accepted: accepted.map((item) => ({ ...omitClientPrice(item), liveStatus: liveJobBadge(item.linkedJob) })),
    earnings: await companyVendorEarnings(companyId),
  };
}

function emptyEarnings() {
  return { totalCents: 0, activeCents: 0, completedCents: 0, count: 0 };
}

async function companyVendorEarnings(companyId: string) {
  const today = todayKey();
  const week = weekRange(today);
  const month = monthRange(today);
  const rows = await prisma.workOpportunity.findMany({
    where: { acceptedCompanyId: companyId, status: "ACCEPTED" },
    select: { payoutCents: true, acceptedAt: true, linkedJob: { select: { status: true } } },
  });
  const bucket = (from: string, to: string) => {
    const totals = emptyEarnings();
    for (const row of rows) {
      if (!row.acceptedAt || !dateKeyInRange(todayKey(row.acceptedAt), from, to)) continue;
      const cents = row.payoutCents ?? 0;
      totals.totalCents += cents;
      totals.count += 1;
      if (row.linkedJob?.status === "COMPLETED") totals.completedCents += cents;
      else totals.activeCents += cents;
    }
    return totals;
  };
  return {
    today: bucket(today, today),
    week: bucket(week.from, week.to),
    month: bucket(month.from, month.to),
  };
}

export async function getCompanyVendorEarnings(viewer: Viewer) {
  const companyId = assertOffice(viewer);
  return companyVendorEarnings(companyId);
}

export async function getCompanyOpportunity(viewer: Viewer, id: string) {
  const companyId = assertOffice(viewer);
  await expireOpenOpportunities();
  const opportunity = await prisma.workOpportunity.findUnique({
    where: { id },
    include: {
      targets: { where: { companyId } },
      messages: { include: { sender: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      linkedJob: { include: { visits: true, fieldCheckIns: { select: { checkOutAt: true } } } },
    },
  });
  if (!opportunity) throw new AuthError("That work order was not found.");
  const targeted = opportunity.targets[0];
  const accepted = opportunity.acceptedCompanyId === companyId;
  if (!accepted && (!targeted || targeted.revokedAt)) throw new AuthError("That work order was not found.");
  return {
    ...omitClientPrice(opportunity),
    accepted,
    declined: Boolean(targeted?.declinedAt),
    liveStatus: liveJobBadge(opportunity.linkedJob),
    messages: opportunity.messages.filter((message) => !message.companyId || message.companyId === companyId || accepted),
  };
}

export async function acceptOpportunity(viewer: Viewer, id: string) {
  const companyId = assertOffice(viewer);
  await expireOpenOpportunities();
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("This company is not approved for work opportunities.");
  const target = await prisma.workOpportunityTarget.findUnique({
    where: { opportunityId_companyId: { opportunityId: id, companyId } },
  });
  if (!target || target.revokedAt || target.declinedAt) throw new AuthError("This work order is no longer available");

  const claimed = await prisma.$transaction(async (tx) => {
    const result = await tx.workOpportunity.updateMany({
      where: { id, status: "OPEN", acceptedCompanyId: null, expiresAt: { gt: new Date() } },
      data: { status: "ACCEPTED", acceptedCompanyId: companyId, acceptedAt: new Date() },
    });
    return result.count;
  });
  if (claimed === 0) {
    const error = new AuthError("This work order is no longer available");
    (error as AuthError & { status?: number }).status = 409;
    throw error;
  }
  const opportunity = await prisma.workOpportunity.findUnique({ where: { id } });
  if (!opportunity) throw new AuthError("This work order is no longer available");
  const job = await ensureNetworkJob(companyId, viewer.userId, opportunity);
  const updated = await prisma.workOpportunity.update({
    where: { id },
    data: { linkedJobId: job.id },
    include: { linkedJob: true },
  });
  return omitClientPrice(updated);
}

export async function declineOpportunity(viewer: Viewer, id: string) {
  const companyId = assertOffice(viewer);
  const target = await prisma.workOpportunityTarget.findUnique({
    where: { opportunityId_companyId: { opportunityId: id, companyId } },
  });
  if (!target || target.revokedAt) throw new AuthError("That work order was not found.");
  return prisma.workOpportunityTarget.update({
    where: { id: target.id },
    data: { declinedAt: new Date() },
  });
}

export async function postOpportunityMessage(viewer: Viewer, id: string, body: string) {
  const text = body.trim();
  if (!text) throw new AuthError("Write a message.");
  const master = viewer.role === "MASTER" && !viewer.supportMode;
  const opportunity = await prisma.workOpportunity.findUnique({ where: { id } });
  if (!opportunity) throw new AuthError("That work order was not found.");
  if (master) {
    assertMaster(viewer);
    if (!opportunity.acceptedCompanyId) throw new AuthError("Wait until a company accepts before messaging.");
    const message = await prisma.workOpportunityMessage.create({
      data: { opportunityId: id, senderUserId: viewer.userId, senderRole: "MASTER", companyId: opportunity.acceptedCompanyId, body: text },
    });
    await notifyCompany(opportunity.acceptedCompanyId, `Message on ${opportunity.workOrderNumber}`, text, opportunity.id);
    return message;
  }
  const companyId = assertOffice(viewer);
  if (opportunity.acceptedCompanyId !== companyId) throw new AuthError("That work order was not found.");
  const message = await prisma.workOpportunityMessage.create({
    data: { opportunityId: id, senderUserId: viewer.userId, senderRole: "COMPANY", companyId, body: text },
  });
  const masterUser = await prisma.user.findFirst({ where: { role: "MASTER", active: true } });
  if (masterUser) {
    try {
      await deliverEmail({
        to: masterUser.email,
        subject: `Company message on ${opportunity.workOrderNumber}`,
        text,
        html: `<p>${text}</p>`,
        from: "Worqtra <notifications@worqtra.com>",
      });
    } catch {
      // Keep messaging available even if mail fails.
    }
  }
  return message;
}
