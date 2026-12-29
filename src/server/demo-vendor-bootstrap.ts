import { randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { addDateKey, todayKey } from "@/lib/dates";
import { hashPassword } from "@/lib/password";
import { saveUpload } from "@/lib/storage";
import type { Viewer } from "@/lib/guards";
import { acceptOpportunity, createAndSendOpportunity, postOpportunityMessage } from "@/server/opportunities";
import { requestPasswordReset } from "@/server/password-reset";
import { createVisit } from "@/server/schedule";

export const DEMO_VENDOR_SLUG = "demo-vendor-co";
export const DEMO_VENDOR_NAME = "Demo Vendor Co";
export const DEMO_VENDOR_TECH_EMAIL = "demo-tech@worqtra.com";
export const DEMO_OPEN_WORK_ORDER = "WO-DEMO-OPEN";
export const DEMO_ACCEPTED_WORK_ORDER = "WO-DEMO-ACCEPTED";
const OPEN_WINDOW_MINUTES = 48 * 60;
const SAMPLE_MESSAGE = "Thanks for accepting. Please arrive between 9 and 11 and text when you are on the way.";

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

async function unusedPasswordHash() {
  return hashPassword(randomBytes(32).toString("hex"));
}

function placeholderPdf(name: string) {
  return new File([Buffer.from("%PDF-1.4 demo vendor document")], name, { type: "application/pdf" });
}

async function masterViewer(): Promise<Viewer> {
  const email = normalizeEmail(process.env.MASTER_ADMIN_EMAIL ?? "");
  const master =
    (email ? await prisma.user.findFirst({ where: { email, role: "MASTER", active: true } }) : null) ??
    (await prisma.user.findFirst({ where: { role: "MASTER", isMasterOwner: true, active: true } })) ??
    (await prisma.user.findFirst({ where: { role: "MASTER", active: true }, orderBy: { createdAt: "asc" } }));
  if (!master) throw new Error("Demo vendor bootstrap needs a platform master user.");
  return {
    userId: master.id,
    email: master.email,
    name: master.name,
    role: "MASTER",
    companyId: null,
    isMasterOwner: master.isMasterOwner,
  };
}

async function ensurePlaceholderDocs(companyId: string) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const data: {
    w9FilePath?: string;
    w9FileName?: string;
    w9UploadedAt?: Date;
    coiFilePath?: string;
    coiFileName?: string;
    coiUploadedAt?: Date;
    coiExpiresAt?: Date;
  } = {};
  if (!company.w9FilePath) {
    data.w9FilePath = await saveUpload(companyId, placeholderPdf("w9.pdf"), {
      prefix: "w9",
      maxBytes: 8_000_000,
      allowed: ["application/pdf"],
    });
    data.w9FileName = "w9.pdf";
    data.w9UploadedAt = new Date();
  }
  if (!company.coiFilePath) {
    data.coiFilePath = await saveUpload(companyId, placeholderPdf("coi.pdf"), {
      prefix: "coi",
      maxBytes: 8_000_000,
      allowed: ["application/pdf"],
    });
    data.coiFileName = "coi.pdf";
    data.coiUploadedAt = new Date();
  }
  data.coiExpiresAt = company.coiExpiresAt ?? new Date("2027-12-31T12:00:00.000Z");
  return prisma.company.update({ where: { id: companyId }, data });
}

async function ensureTech(companyId: string) {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_VENDOR_TECH_EMAIL } });
  if (existing) {
    if (existing.companyId !== companyId) {
      console.log("Demo vendor bootstrap: technician placeholder email is already used by another account.");
      return existing.companyId === companyId ? existing : null;
    }
    return existing;
  }
  return prisma.user.create({
    data: {
      companyId,
      name: "Demo Tech",
      email: DEMO_VENDOR_TECH_EMAIL,
      passwordHash: await unusedPasswordHash(),
      role: "TECHNICIAN",
    },
  });
}

async function ensureOpenWorkOrder(master: Viewer, companyId: string) {
  const existing = await prisma.workOpportunity.findUnique({ where: { workOrderNumber: DEMO_OPEN_WORK_ORDER } });
  if (existing) {
    const targeted = await prisma.workOpportunityTarget.findUnique({
      where: { opportunityId_companyId: { opportunityId: existing.id, companyId } },
    });
    if (!targeted) throw new Error("Demo open work order exists for a different vendor.");
    if (existing.status === "OPEN" && existing.expiresAt.getTime() < Date.now() + 60 * 60 * 1000) {
      await prisma.workOpportunity.update({
        where: { id: existing.id },
        data: { expiresAt: new Date(Date.now() + OPEN_WINDOW_MINUTES * 60_000), acceptWindowMinutes: OPEN_WINDOW_MINUTES },
      });
    }
    return existing;
  }
  return createAndSendOpportunity(master, {
    workOrderNumber: DEMO_OPEN_WORK_ORDER,
    title: "Replace a leaking kitchen faucet",
    description: "Homeowner reports a slow drip at the kitchen faucet. Diagnose and replace the faucet if needed.",
    trades: ["Plumbing"],
    propertyAddress: "1600 Glenarm Place",
    city: "Denver",
    state: "CO",
    zip: "80202",
    pricingMode: "FIXED_PAYOUT",
    payoutCents: 18500,
    clientPriceCents: 32000,
    acceptWindowMinutes: OPEN_WINDOW_MINUTES,
    targetMode: "SELECTED",
    companyIds: [companyId],
  });
}

async function ensureAcceptedWorkOrder(master: Viewer, admin: Viewer, companyId: string, techId: string | null) {
  let opportunity = await prisma.workOpportunity.findUnique({ where: { workOrderNumber: DEMO_ACCEPTED_WORK_ORDER } });
  if (opportunity) {
    const targeted = await prisma.workOpportunityTarget.findUnique({
      where: { opportunityId_companyId: { opportunityId: opportunity.id, companyId } },
    });
    if (!targeted && opportunity.acceptedCompanyId !== companyId) {
      throw new Error("Demo accepted work order exists for a different vendor.");
    }
  } else {
    opportunity = await createAndSendOpportunity(master, {
      workOrderNumber: DEMO_ACCEPTED_WORK_ORDER,
      title: "Patch and paint a hallway wall",
      description: "Repair a small drywall ding in the hallway and paint the wall to match.",
      trades: ["Painting"],
      propertyAddress: "2500 E Colfax Ave",
      city: "Denver",
      state: "CO",
      zip: "80206",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 24000,
      clientPriceCents: 41000,
      acceptWindowMinutes: OPEN_WINDOW_MINUTES,
      targetMode: "SELECTED",
      companyIds: [companyId],
    });
  }
  if (opportunity.status === "OPEN") {
    opportunity = await prisma.workOpportunity.findUniqueOrThrow({
      where: { id: (await acceptOpportunity(admin, opportunity.id)).id },
    });
  }
  if (opportunity.linkedJobId) {
    const visit = await prisma.visit.findFirst({ where: { jobId: opportunity.linkedJobId } });
    if (!visit) {
      await createVisit(admin, {
        jobId: opportunity.linkedJobId,
        technicianId: techId,
        date: addDateKey(todayKey(), 1),
        start: "09:00",
        end: "11:00",
        notes: "Demo vendor visit",
      });
    }
  }
  const messages = await prisma.workOpportunityMessage.count({ where: { opportunityId: opportunity.id } });
  if (messages === 0) {
    await postOpportunityMessage(master, opportunity.id, SAMPLE_MESSAGE);
  }
  return opportunity;
}

export async function bootstrapDemoVendor(emailInput = process.env.DEMO_VENDOR_EMAIL ?? "") {
  const email = normalizeEmail(emailInput);
  if (!email) return { status: "skipped" as const };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("DEMO_VENDOR_EMAIL is not a valid email address.");
  }

  const existingUser = await prisma.user.findUnique({ where: { email }, include: { company: true } });
  if (existingUser && existingUser.company?.slug !== DEMO_VENDOR_SLUG) {
    throw new Error("DEMO_VENDOR_EMAIL belongs to a different account.");
  }

  let company = await prisma.company.findUnique({ where: { slug: DEMO_VENDOR_SLUG } });
  if (company && company.name !== DEMO_VENDOR_NAME) {
    throw new Error("The demo vendor slug is already used by another company.");
  }
  if (!company) {
    company = await prisma.company.create({
      data: {
        name: DEMO_VENDOR_NAME,
        slug: DEMO_VENDOR_SLUG,
        email,
        phone: "",
        city: "Denver",
        state: "CO",
        postalCode: "80202",
        addressLine: "1700 Lincoln Street",
        plan: "GROWTH",
        status: "ACTIVE",
        subscriptionStatus: "ACTIVE",
        billingMode: "STUB",
        comped: true,
        estimateTerms: "This estimate is valid for 30 days. Work is scheduled after approval.",
        invoiceTerms: "Payment is due within 14 days of the invoice date.",
      },
    });
  } else {
    company = await prisma.company.update({
      where: { id: company.id },
      data: {
        name: DEMO_VENDOR_NAME,
        email,
        city: "Denver",
        state: "CO",
        plan: "GROWTH",
        status: "ACTIVE",
        subscriptionStatus: "ACTIVE",
        comped: true,
      },
    });
  }

  let admin = existingUser;
  let createdAdmin = false;
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        companyId: company.id,
        name: "Demo Owner",
        email,
        passwordHash: await unusedPasswordHash(),
        role: "ADMIN",
      },
      include: { company: true },
    });
    createdAdmin = true;
  } else if (admin.companyId !== company.id || admin.role !== "ADMIN") {
    throw new Error("DEMO_VENDOR_EMAIL belongs to a different account.");
  } else if (admin.name !== "Demo Owner") {
    admin = await prisma.user.update({
      where: { id: admin.id },
      data: { name: "Demo Owner", active: true },
      include: { company: true },
    });
  }

  await prisma.company.update({
    where: { id: company.id },
    data: {
      workNetworkOptIn: true,
      vendorTrades: ["General Maintenance", "Plumbing", "Painting"],
      vendorStates: ["CO"],
      vendorCities: ["Denver", "Aurora", "Lakewood"],
      vendorStatus: "APPROVED",
      vendorApprovedAt: company.vendorApprovedAt ?? new Date(),
      vendorReviewNote: null,
    },
  });
  await ensurePlaceholderDocs(company.id);
  await prisma.company.update({
    where: { id: company.id },
    data: { vendorStatus: "APPROVED", workNetworkOptIn: true },
  });

  const tech = await ensureTech(company.id);
  const master = await masterViewer();
  const adminViewer: Viewer = {
    userId: admin.id,
    email: admin.email,
    name: admin.name,
    role: "ADMIN",
    companyId: company.id,
  };
  const open = await ensureOpenWorkOrder(master, company.id);
  const accepted = await ensureAcceptedWorkOrder(master, adminViewer, company.id, tech?.id ?? null);
  const approved = await prisma.company.findUniqueOrThrow({ where: { id: company.id }, select: { vendorStatus: true } });
  console.log(
    `Demo vendor ready: ${DEMO_VENDOR_NAME} ${approved.vendorStatus}; ${open.workOrderNumber} ${open.status}; ${accepted.workOrderNumber} ${accepted.status}.`,
  );

  let reset: "sent" | "skipped" | "failed" = "skipped";
  if (createdAdmin) {
    const result = await requestPasswordReset(email);
    reset = result.sent ? "sent" : "failed";
    console.log(reset === "sent" ? "Demo vendor reset email sent." : "Demo vendor reset email failed.");
  }

  return {
    status: createdAdmin ? ("created" as const) : ("present" as const),
    companyId: company.id,
    reset,
  };
}
