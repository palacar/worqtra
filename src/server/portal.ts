import { prisma } from "@/lib/db";
import { estimateDisplayStatus } from "@/lib/billing-math";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { publicToken } from "@/lib/token";
import { nextNumber } from "@/server/numbers";
import { requireActiveCompany } from "@/server/scope";

const OPEN_QUOTE = ["SENT", "VIEWED", "CHANGES_REQUESTED"] as const;

export function portalQuoteLabel(status: string) {
  if (status === "SENT" || status === "VIEWED") return "Awaiting response";
  if (status === "CHANGES_REQUESTED") return "Changes requested";
  if (status === "APPROVED" || status === "CONVERTED") return "Approved";
  if (status === "DECLINED") return "Declined";
  if (status === "EXPIRED") return "Expired";
  return status;
}

function cleanBody(body: string) {
  const text = body.trim();
  if (text.length < 2) throw new AuthError("Write a short message.");
  if (text.length > 4000) throw new AuthError("Keep the message under 4,000 characters.");
  return text;
}

function assertSignature(data: string) {
  if (!data.startsWith("data:image/png;base64,")) throw new AuthError("Add a signature before approving.");
  if (data.length > 350_000) throw new AuthError("That signature image is too large. Clear it and sign again.");
  return data;
}

export async function clientByPortalToken(token: string) {
  if (!token || token.length < 16 || token.length > 80) return null;
  const client = await prisma.client.findUnique({
    where: { portalToken: token },
    include: { company: true },
  });
  if (!client || client.company.status !== "ACTIVE") return null;
  return client;
}

async function requirePortalQuote(token: string, estimateId: string) {
  const client = await clientByPortalToken(token);
  if (!client) throw new AuthError("This client portal link is not active.");
  const estimate = await prisma.estimate.findFirst({
    where: { id: estimateId, clientId: client.id, companyId: client.companyId, status: { not: "DRAFT" } },
    include: {
      lines: { orderBy: { sortOrder: "asc" } },
      property: true,
      company: true,
      client: true,
      quoteMessages: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!estimate) throw new AuthError("That quote is not on this client portal.");
  return { client, estimate };
}

export async function getPortalDashboard(token: string) {
  const client = await clientByPortalToken(token);
  if (!client) return null;
  const [estimates, jobs, invoices, requests, properties, visits] = await Promise.all([
    prisma.estimate.findMany({
      where: { clientId: client.id, companyId: client.companyId, status: { not: "DRAFT" } },
      include: { property: true, job: { select: { number: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.job.findMany({
      where: { clientId: client.id, companyId: client.companyId, status: { not: "CANCELED" } },
      include: {
        property: true,
        visits: { where: { status: { not: "CANCELED" } }, orderBy: { startsAt: "asc" }, take: 3 },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { clientId: client.id, companyId: client.companyId, status: { notIn: ["DRAFT", "VOID"] } },
      include: { property: true, job: { select: { number: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.request.findMany({
      where: { clientId: client.id, companyId: client.companyId },
      include: { property: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.property.findMany({
      where: { clientId: client.id, companyId: client.companyId },
      orderBy: { label: "asc" },
    }),
    prisma.visit.findMany({
      where: {
        companyId: client.companyId,
        status: { not: "CANCELED" },
        OR: [
          { job: { clientId: client.id, companyId: client.companyId } },
          { request: { clientId: client.id, companyId: client.companyId } },
        ],
      },
      include: {
        job: { include: { property: true } },
        request: { include: { property: true } },
      },
      orderBy: { startsAt: "asc" },
    }),
  ]);
  return { client, estimates, jobs, invoices, requests, properties, visits };
}

export async function submitPortalRequest(
  token: string,
  input: { title: string; description: string; propertyId?: string | null; preferredDate?: string | null },
) {
  const client = await clientByPortalToken(token);
  if (!client) throw new AuthError("This client portal link is not active.");
  await requireActiveCompany(client.companyId);
  const title = input.title.trim();
  if (title.length < 2) throw new AuthError("Add a short title for the request.");
  if (title.length > 160) throw new AuthError("Keep the title under 160 characters.");
  const description = input.description.trim();
  if (description.length > 4000) throw new AuthError("Keep the details under 4,000 characters.");
  const propertyId = input.propertyId || null;
  if (propertyId) {
    const property = await prisma.property.findFirst({
      where: { id: propertyId, clientId: client.id, companyId: client.companyId },
    });
    if (!property) throw new AuthError("Choose one of your properties.");
  }
  const author = await prisma.user.findFirst({
    where: { companyId: client.companyId, active: true, role: { in: ["ADMIN", "MANAGER"] } },
    orderBy: { createdAt: "asc" },
  });
  if (!author) throw new AuthError("This company cannot receive requests right now.");
  const preferredDate =
    input.preferredDate && /^\d{4}-\d{2}-\d{2}$/.test(input.preferredDate)
      ? new Date(`${input.preferredDate}T12:00:00.000Z`)
      : null;
  return prisma.request.create({
    data: {
      companyId: client.companyId,
      clientId: client.id,
      propertyId,
      number: await nextNumber(client.companyId, "request"),
      title,
      description: description
        ? `Submitted from the client portal.\n\n${description}`
        : "Submitted from the client portal.",
      preferredDate,
      status: "NEW",
      createdById: author.id,
    },
  });
}

export async function getPortalInvoice(token: string, invoiceId: string) {
  const client = await clientByPortalToken(token);
  if (!client) return null;
  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      clientId: client.id,
      companyId: client.companyId,
      status: { notIn: ["DRAFT", "VOID"] },
    },
    include: {
      lines: { orderBy: { sortOrder: "asc" } },
      property: true,
      company: true,
      client: true,
    },
  });
  if (!invoice) return null;
  const viewedAt = new Date();
  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      portalViewedAt: viewedAt,
      ...(invoice.status === "SENT" ? { status: "VIEWED", viewedAt: invoice.viewedAt ?? viewedAt } : {}),
    },
  });
  return { ...invoice, portalViewedAt: viewedAt };
}

export async function getPortalQuote(token: string, estimateId: string) {
  try {
    const { estimate } = await requirePortalQuote(token, estimateId);
    await prisma.quoteMessage.updateMany({
      where: { estimateId: estimate.id, clientId: estimate.clientId, authorRole: "OFFICE", clientReadAt: null },
      data: { clientReadAt: new Date() },
    });
    const viewedAt = new Date();
    await prisma.estimate.update({
      where: { id: estimate.id },
      data: {
        portalViewedAt: viewedAt,
        ...(estimate.status === "SENT" ? { status: "VIEWED", viewedAt: estimate.viewedAt ?? viewedAt } : {}),
      },
    });
    estimate.portalViewedAt = viewedAt;
    const { recordClientQuoteView } = await import("@/server/notifications");
    await recordClientQuoteView(estimate.id);
    if (estimate.status === "SENT") {
      estimate.status = "VIEWED";
      estimate.viewedAt = estimate.viewedAt ?? viewedAt;
    }
    return estimate;
  } catch (error) {
    if (error instanceof AuthError) return null;
    throw error;
  }
}

export async function signPortalQuote(
  token: string,
  estimateId: string,
  input: { name: string; signatureData: string },
) {
  const { estimate } = await requirePortalQuote(token, estimateId);
  if (!OPEN_QUOTE.includes(estimate.status as (typeof OPEN_QUOTE)[number])) {
    throw new AuthError("This quote can no longer be signed.");
  }
  if (estimateDisplayStatus(estimate) === "EXPIRED") {
    throw new AuthError("This quote has expired. Ask the company to send an updated one.");
  }
  const name = input.name.trim();
  if (name.length < 2) throw new AuthError("Type your name to sign.");
  const signatureData = assertSignature(input.signatureData);
  const signedAt = new Date();
  await prisma.estimate.update({
    where: { id: estimate.id },
    data: {
      status: "APPROVED",
      decisionName: name,
      signedByName: name,
      signedAt,
      signatureData,
      approvedAt: signedAt,
      declinedAt: null,
    },
  });
  const { notifyQuoteDecision } = await import("@/server/notifications");
  await notifyQuoteDecision(estimate.id, "quoteApproved");
  return { signedAt };
}

export async function declinePortalQuote(token: string, estimateId: string, reason: string) {
  const { estimate } = await requirePortalQuote(token, estimateId);
  if (!OPEN_QUOTE.includes(estimate.status as (typeof OPEN_QUOTE)[number])) {
    throw new AuthError("This quote can no longer be declined.");
  }
  await prisma.estimate.update({
    where: { id: estimate.id },
    data: {
      status: "DECLINED",
      decisionNote: reason.trim() || null,
      declinedAt: new Date(),
      approvedAt: null,
    },
  });
  const { notifyQuoteDecision } = await import("@/server/notifications");
  await notifyQuoteDecision(estimate.id, "quoteDeclined");
}

export async function postPortalQuoteMessage(
  token: string,
  estimateId: string,
  body: string,
  requestChanges: boolean,
) {
  const { client, estimate } = await requirePortalQuote(token, estimateId);
  const text = cleanBody(body);
  await prisma.quoteMessage.create({
    data: {
      companyId: client.companyId,
      clientId: client.id,
      estimateId: estimate.id,
      authorRole: "CLIENT",
      authorName: client.name,
      body: text,
      clientReadAt: new Date(),
    },
  });
  if (requestChanges && OPEN_QUOTE.includes(estimate.status as (typeof OPEN_QUOTE)[number])) {
    await prisma.estimate.update({
      where: { id: estimate.id },
      data: { status: "CHANGES_REQUESTED" },
    });
    const { notifyQuoteDecision } = await import("@/server/notifications");
    await notifyQuoteDecision(estimate.id, "quoteChanges");
  }
}

export async function listQuoteMessages(viewer: Viewer, estimateId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.view");
  const estimate = await prisma.estimate.findFirst({ where: { id: estimateId, companyId } });
  if (!estimate) return [];
  await prisma.quoteMessage.updateMany({
    where: { estimateId, companyId, authorRole: "CLIENT", officeReadAt: null },
    data: { officeReadAt: new Date() },
  });
  return prisma.quoteMessage.findMany({
    where: { estimateId, companyId },
    orderBy: { createdAt: "asc" },
  });
}

export async function replyToQuote(viewer: Viewer, estimateId: string, body: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({ where: { id: estimateId, companyId } });
  if (!estimate) throw new AuthError("That quote is not in your company.");
  return prisma.quoteMessage.create({
    data: {
      companyId,
      clientId: estimate.clientId,
      estimateId: estimate.id,
      authorRole: "OFFICE",
      authorName: viewer.name,
      body: cleanBody(body),
      officeReadAt: new Date(),
    },
  });
}

export async function recentClientActivity(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.view");
  const [messages, signed] = await Promise.all([
    prisma.quoteMessage.findMany({
      where: { companyId, authorRole: "CLIENT" },
      include: { estimate: { select: { id: true, number: true, title: true } }, client: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.estimate.findMany({
      where: { companyId, signedAt: { not: null } },
      include: { client: { select: { name: true } } },
      orderBy: { signedAt: "desc" },
      take: 5,
    }),
  ]);
  return { messages, signed };
}

export async function ensurePortalTokens() {
  const missing = await prisma.client.findMany({ where: { portalToken: "" }, select: { id: true } });
  for (const client of missing) {
    await prisma.client.update({ where: { id: client.id }, data: { portalToken: publicToken() } });
  }
}
