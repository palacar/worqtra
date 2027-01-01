import "dotenv/config";
import fs from "fs";
import path from "path";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";

function uploadsRoot() {
  const configured = process.env.UPLOADS_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), "storage", "uploads");
}

function clearUploads() {
  const root = uploadsRoot();
  fs.mkdirSync(root, { recursive: true });
  for (const entry of fs.readdirSync(root)) {
    if (entry === "lost+found") continue;
    const target = path.join(root, entry);
    try {
      fs.rmSync(target, { recursive: true, force: true });
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      if (entry === "lost+found" && (code === "EACCES" || code === "EBUSY")) continue;
      throw error;
    }
  }
}
import { computeTotals } from "../src/lib/billing-math";
import { addDateKey, dateKeyToNoonUtc, todayKey, zonedDateTime } from "../src/lib/dates";
import { DEMO_PASSWORD } from "../src/lib/demo-accounts";
import { publicToken } from "../src/lib/token";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6nAAAAAElFTkSuQmCC",
  "base64",
);

function day(offset: number) {
  return dateKeyToNoonUtc(addDateKey(todayKey(), offset));
}

function at(offset: number, time: string) {
  return zonedDateTime(addDateKey(todayKey(), offset), time);
}

async function wipe() {
  await prisma.payment.deleteMany();
  await prisma.fieldPhoto.deleteMany();
  await prisma.fieldNote.deleteMany();
  await prisma.fieldCheckInAudit.deleteMany();
  await prisma.fieldCheckIn.deleteMany();
  await prisma.message.deleteMany();
  await prisma.timeEntry.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.visit.deleteMany();
  await prisma.invoiceLine.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.estimateLine.deleteMany();
  await prisma.job.deleteMany();
  await prisma.estimate.deleteMany();
  await prisma.quoteTemplateItem.deleteMany();
  await prisma.quoteTemplate.deleteMany();
  await prisma.request.deleteMany();
  await prisma.property.deleteMany();
  await prisma.client.deleteMany();
  await prisma.supportTicket.deleteMany();
  await prisma.billingEvent.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.company.deleteMany();
  clearUploads();
}

async function main() {
  const reset = process.env.SEED_RESET === "true";
  const existing = await prisma.user.count();
  if (existing > 0 && !reset) {
    console.log("Database already has users. Skipping seed so existing data is left in place.");
    console.log("Set SEED_RESET=true to replace the demo data.");
    return;
  }
  await wipe();
  const passwordHash = await hash(DEMO_PASSWORD, 10);
  await seedLine(passwordHash);
  await seedHarbor(passwordHash);
  await prisma.user.create({
    data: {
      name: "Carlos Palacios",
      email: "carlos.palacios@worqtra.test",
      passwordHash,
      role: "MASTER",
      isMasterOwner: true,
      phone: "(512) 555-0100",
    },
  });
  console.log("Seeded Worqtra demo data.");
  console.log(`Password for every account: ${DEMO_PASSWORD}`);
}

async function seedLine(passwordHash: string) {
  const company = await prisma.company.create({
    data: {
      name: "Line Remodeling LLC",
      slug: "line-remodeling",
      email: "hello@lineremodeling.test",
      phone: "(512) 555-0148",
      website: "lineremodeling.test",
      addressLine: "418 W 6th St",
      city: "Austin",
      state: "TX",
      postalCode: "78701",
      brandColor: "#9a3412",
      defaultTaxPercent: 8.25,
      estimateTerms: "This estimate is valid for 30 days. A 40% deposit schedules the work. Workmanship is warranted for one year.",
      invoiceTerms: "Payment is due within 14 days. Past-due balances accrue a 1.5% monthly finance charge.",
      plan: "GROWTH",
      subscriptionStatus: "ACTIVE",
      billingMode: "STUB",
      currentPeriodEnd: day(30),
      estimateSeq: 2218,
      invoiceSeq: 3201,
      jobSeq: 4108,
      requestSeq: 1102,
    },
  });
  const [carlos, maria, jake, luis] = await Promise.all([
    user(company.id, "Carlos Palacios", "carlos@lineremodeling.test", "ADMIN", passwordHash, 0, "(512) 555-0148", "#7c2d12"),
    user(company.id, "Maria Santos", "maria.santos@lineremodeling.test", "MANAGER", passwordHash, 0, "(512) 555-0172", "#9a3412"),
    user(company.id, "Jake Ortiz", "jake.ortiz@lineremodeling.test", "TECHNICIAN", passwordHash, 3800, "(512) 555-0119", "#9a3412"),
    user(company.id, "Luis Alvarez", "luis.alvarez@lineremodeling.test", "TECHNICIAN", passwordHash, 3200, "(512) 555-0164", "#0f6e56"),
  ]);
  await prisma.billingEvent.create({
    data: {
      companyId: company.id,
      message: "Growth plan marked active in stub mode. $89.99 for up to 10 staff users. No card was charged.",
    },
  });

  const elena = await client(company.id, "Elena Vasquez", "elena.vasquez@email.test", "(512) 555-2201", "Prefers morning arrivals. Dog is friendly.");
  const elenaHome = await property(company.id, elena.id, "Home", "1842 Maple Ridge Rd", "Austin", "TX", "78745");
  const chen = await client(company.id, "David Chen", "david.chen@email.test", "(512) 555-2288", "Primary bath remodel.");
  const chenHome = await property(company.id, chen.id, "Home", "90 Barton Springs Rd", "Austin", "TX", "78704");
  const nair = await client(company.id, "Priya Nair", "priya.nair@email.test", "(512) 555-2144", "");
  const nairHome = await property(company.id, nair.id, "Home", "411 S Congress Ave", "Austin", "TX", "78704");
  const ortiz = await client(company.id, "Camille Ortiz", "camille.ortiz@email.test", "(512) 555-2190", "Invoice is overdue. Maria left a voicemail.");
  const ortizHome = await property(company.id, ortiz.id, "Home", "22 E Cesar Chavez St", "Austin", "TX", "78701");
  const westlake = await client(company.id, "Westlake Dental", "office@westlakedental.test", "(512) 555-2400", "Commercial. Pay from the office manager.");
  await prisma.client.update({
    where: { id: westlake.id },
    data: {
      companyName: "Westlake Dental",
      useCompanyNameAsPrimary: true,
      firstName: "Morgan",
      lastName: "Ellis",
      leadSource: "Referral",
      tags: ["Commercial", "Net 30"],
      billingSameAsProperty: false,
      billingLine1: "100 Congress Ave",
      billingCity: "Austin",
      billingState: "TX",
      billingPostalCode: "78701",
    },
  });
  await prisma.clientContact.updateMany({
    where: { clientId: westlake.id, isPrimary: true },
    data: { firstName: "Morgan", lastName: "Ellis", roleTitle: "Office manager" },
  });
  await prisma.clientContact.createMany({
    data: [
      { companyId: company.id, clientId: westlake.id, firstName: "Riley", lastName: "Chen", roleTitle: "Billing", isPrimary: false },
      { companyId: company.id, clientId: westlake.id, firstName: "Sam", lastName: "Patel", roleTitle: "Facilities", isPrimary: false },
      { companyId: company.id, clientId: westlake.id, firstName: "Jordan", lastName: "Hale", roleTitle: "Owner", isPrimary: false },
    ],
  });
  const westlakeExtras = await prisma.clientContact.findMany({
    where: { clientId: westlake.id, isPrimary: false },
    orderBy: { createdAt: "asc" },
  });
  const extraEmails = ["billing@westlake.test", "facilities@westlake.test", "jordan.hale@westlake.test"];
  const extraPhones = ["5125552499", "5125552488", "5125552477"];
  for (const [index, contact] of westlakeExtras.entries()) {
    await prisma.clientContactEmail.create({ data: { contactId: contact.id, email: extraEmails[index]!, label: "Work" } });
    await prisma.clientContactPhone.create({ data: { contactId: contact.id, phone: extraPhones[index]!, type: "WORK" } });
  }
  const westlakeOffice = await property(company.id, westlake.id, "Office", "800 W 6th St", "Austin", "TX", "78703");
  const helen = await client(company.id, "Helen Cho", "helen.cho@email.test", "(512) 555-2333", "");
  const helenHome = await property(company.id, helen.id, "Home", "14 Enfield Rd", "Austin", "TX", "78703");
  const anita = await client(company.id, "Anita Flores", "anita.flores@email.test", "(512) 555-2018", "Garage door sticks halfway.");
  const anitaHome = await property(company.id, anita.id, "Home", "902 W Mary St", "Austin", "TX", "78704");
  const becker = await client(company.id, "Tom Becker", "tom.becker@email.test", "(512) 555-2770", "Declined the whole-home repaint.");
  const beckerHome = await property(company.id, becker.id, "Home", "5100 Avenue F", "Austin", "TX", "78751");

  await prisma.request.create({
    data: {
      companyId: company.id,
      clientId: anita.id,
      propertyId: anitaHome.id,
      number: "REQ-1101",
      title: "Garage door off the track",
      description: "Door stops halfway and the opener clicks. Anita is home after 3pm.",
      status: "NEW",
      preferredDate: day(3),
      createdById: maria.id,
    },
  });
  const deckRequest = await prisma.request.create({
    data: {
      companyId: company.id,
      clientId: nair.id,
      propertyId: nairHome.id,
      number: "REQ-1102",
      title: "Rear deck boards and rail",
      description: "Soft boards on the south edge and a loose rail by the steps.",
      status: "QUOTED",
      createdById: maria.id,
    },
  });

  const kitchenLines = [
    { description: "Demo and haul-away", quantity: 1, unitPriceCents: 185000, taxable: true },
    { description: "Custom shaker cabinets", quantity: 1, unitPriceCents: 860000, taxable: true },
    { description: "Quartz counters", quantity: 42, unitPriceCents: 7800, taxable: true },
    { description: "Install labor", quantity: 24, unitPriceCents: 9500, taxable: true },
    { description: "Plumbing relocation", quantity: 1, unitPriceCents: 64000, taxable: false },
  ];
  const kitchenTotals = computeTotals({ lines: kitchenLines, taxPercent: 8.25, discountType: "NONE" });
  const kitchenEstimate = await estimate(company.id, {
    clientId: elena.id,
    propertyId: elenaHome.id,
    number: "EST-2210",
    title: "Maple Ridge kitchen",
    status: "CONVERTED",
    issue: -20,
    expiry: 10,
    lines: kitchenLines,
    totals: kitchenTotals,
    notes: "Cabinets are maple, shaker, white. Deposit received against the progress invoice.",
    terms: company.estimateTerms,
    authorId: maria.id,
    approved: true,
    decisionName: "Elena Vasquez",
  });

  const bathLines = [
    { description: "Demo existing bath", quantity: 1, unitPriceCents: 220000, taxable: true },
    { description: "Tile, installed", quantity: 180, unitPriceCents: 1850, taxable: true },
    { description: "Fixtures and glass", quantity: 1, unitPriceCents: 480000, taxable: true },
    { description: "Finish labor", quantity: 32, unitPriceCents: 9500, taxable: true },
  ];
  await estimate(company.id, {
    clientId: chen.id,
    propertyId: chenHome.id,
    number: "EST-2214",
    title: "Primary bath remodel",
    status: "VIEWED",
    issue: -6,
    expiry: 24,
    lines: bathLines,
    totals: computeTotals({ lines: bathLines, taxPercent: 8.25, discountType: "NONE" }),
    descriptionOfWork: "Remove the existing tub surround, keep the tub location, and install tile, fixtures, and clear glass.",
    notes: "Keeps the tub location. Glass is clear, not frosted.",
    terms: company.estimateTerms,
    authorId: maria.id,
    viewed: true,
  });

  const deckLines = [
    { description: "Deck boards", quantity: 1, unitPriceCents: 420000, taxable: true },
    { description: "Railings", quantity: 1, unitPriceCents: 180000, taxable: true },
    { description: "Labor", quantity: 16, unitPriceCents: 8500, taxable: true },
  ];
  await estimate(company.id, {
    clientId: nair.id,
    propertyId: nairHome.id,
    requestId: deckRequest.id,
    number: "EST-2218",
    title: "Rear deck repair",
    status: "DRAFT",
    issue: 0,
    expiry: 30,
    lines: deckLines,
    totals: computeTotals({ lines: deckLines, taxPercent: 8.25, discountType: "PERCENT", discountPercent: 5 }),
    discountType: "PERCENT",
    discountPercent: 5,
    notes: "Draft for Maria to review before it goes to Priya.",
    terms: company.estimateTerms,
    authorId: carlos.id,
  });

  const paintLines = [
    { description: "Interior repaint", quantity: 2400, unitPriceCents: 350, taxable: true },
    { description: "Prep and patch", quantity: 1, unitPriceCents: 60000, taxable: true },
  ];
  await estimate(company.id, {
    clientId: becker.id,
    propertyId: beckerHome.id,
    number: "EST-2204",
    title: "Whole-home repaint",
    status: "DECLINED",
    issue: -18,
    expiry: -3,
    lines: paintLines,
    totals: computeTotals({ lines: paintLines, taxPercent: 8.25, discountType: "NONE" }),
    notes: "Includes ceilings. Excludes the detached garage.",
    terms: company.estimateTerms,
    authorId: maria.id,
    declined: true,
    decisionName: "Tom Becker",
    decisionNote: "Going to hold off until spring.",
  });

  const kitchenJob = await prisma.job.create({
    data: {
      companyId: company.id,
      clientId: elena.id,
      propertyId: elenaHome.id,
      estimateId: kitchenEstimate.id,
      number: "JOB-4102",
      title: "Maple Ridge kitchen",
      description: "Full kitchen. Cabinets land Thursday.",
      status: "IN_PROGRESS",
      assignedTechnicianId: jake.id,
      internalNote: "Protect the oak floors in the hall.",
      createdById: maria.id,
    },
  });
  const helenJob = await prisma.job.create({
    data: {
      companyId: company.id,
      clientId: helen.id,
      propertyId: helenHome.id,
      number: "JOB-4108",
      title: "Powder room punch list",
      description: "Touch up paint, reset the sconce, and recaulk the sink.",
      status: "SCHEDULED",
      assignedTechnicianId: luis.id,
      createdById: maria.id,
    },
  });
  const ortizJob = await prisma.job.create({
    data: {
      companyId: company.id,
      clientId: ortiz.id,
      propertyId: ortizHome.id,
      number: "JOB-4090",
      title: "Bath leak repair",
      description: "Drywall, vanity, and paint after the supply line leak.",
      status: "COMPLETED",
      assignedTechnicianId: jake.id,
      createdById: maria.id,
    },
  });
  const westlakeJob = await prisma.job.create({
    data: {
      companyId: company.id,
      clientId: westlake.id,
      propertyId: westlakeOffice.id,
      number: "JOB-4088",
      title: "Lobby refresh",
      description: "Paint and lighting swap in the waiting room.",
      status: "COMPLETED",
      assignedTechnicianId: jake.id,
      createdById: carlos.id,
    },
  });

  await visit(company.id, kitchenJob.id, jake.id, 0, "08:00", "12:00", "Demo day");
  await visit(company.id, kitchenJob.id, jake.id, 1, "09:00", "13:00", "Cabinet delivery");
  await visit(company.id, helenJob.id, luis.id, 0, "08:00", "12:00", "Punch list");
  await visit(company.id, helenJob.id, luis.id, 2, "10:00", "14:00", "Return for touch-up");

  const progressLines = [
    { description: "Demolition progress", quantity: 1, unitPriceCents: 240000, taxable: true },
    { description: "Cabinet deposit", quantity: 1, unitPriceCents: 430000, taxable: true },
  ];
  const progress = computeTotals({ lines: progressLines, taxPercent: 8.25, discountType: "NONE" });
  const progressInvoice = await invoice(company.id, {
    clientId: elena.id,
    propertyId: elenaHome.id,
    jobId: kitchenJob.id,
    estimateId: kitchenEstimate.id,
    number: "INV-3201",
    title: "Maple Ridge kitchen — progress",
    status: "PARTIAL",
    issue: -4,
    due: 7,
    lines: progressLines,
    totals: progress,
    terms: company.invoiceTerms,
    authorId: maria.id,
    paidCents: 400000,
  });
  await prisma.payment.create({
    data: {
      companyId: company.id,
      invoiceId: progressInvoice.id,
      amountCents: 400000,
      method: "CHECK",
      reference: "1044",
      note: "Deposit check",
      receivedAt: day(-3),
      recordedById: maria.id,
      source: "MANUAL",
    },
  });

  const ortizLines = [
    { description: "Drywall repair", quantity: 1, unitPriceCents: 68000, taxable: true },
    { description: "Vanity supply and install", quantity: 1, unitPriceCents: 112000, taxable: true },
    { description: "Paint", quantity: 1, unitPriceCents: 34000, taxable: true },
  ];
  const ortizTotals = computeTotals({ lines: ortizLines, taxPercent: 8.25, discountType: "NONE" });
  await invoice(company.id, {
    clientId: ortiz.id,
    propertyId: ortizHome.id,
    jobId: ortizJob.id,
    number: "INV-3188",
    title: "Bath leak repair",
    status: "SENT",
    issue: -24,
    due: -18,
    lines: ortizLines,
    totals: ortizTotals,
    terms: company.invoiceTerms,
    notes: "Please remit to the office address.",
    authorId: maria.id,
    sent: true,
  });

  const westLines = [
    { description: "Lobby paint", quantity: 1, unitPriceCents: 96000, taxable: true },
    { description: "Lighting swap", quantity: 1, unitPriceCents: 54000, taxable: true },
  ];
  const westTotals = computeTotals({ lines: westLines, taxPercent: 8.25, discountType: "NONE" });
  const westInvoice = await invoice(company.id, {
    clientId: westlake.id,
    propertyId: westlakeOffice.id,
    jobId: westlakeJob.id,
    number: "INV-3170",
    title: "Lobby refresh",
    status: "PAID",
    issue: -16,
    due: -2,
    lines: westLines,
    totals: westTotals,
    terms: company.invoiceTerms,
    authorId: carlos.id,
    paidCents: westTotals.totalCents,
    sent: true,
  });
  await prisma.payment.create({
    data: {
      companyId: company.id,
      invoiceId: westInvoice.id,
      amountCents: westTotals.totalCents,
      method: "ACH",
      reference: "WEST-8841",
      receivedAt: day(-8),
      recordedById: carlos.id,
      source: "MANUAL",
    },
  });

  await prisma.timeEntry.createMany({
    data: [
      entry(company.id, jake.id, kitchenJob.id, -4, "09:00", "15:00", "APPROVED", maria.id, "Cabinet layout"),
      entry(company.id, jake.id, kitchenJob.id, -3, "08:00", "12:00", "APPROVED", maria.id, ""),
      entry(company.id, jake.id, kitchenJob.id, -3, "12:30", "16:30", "APPROVED", maria.id, ""),
      entry(company.id, jake.id, kitchenJob.id, -3, "16:30", "18:30", "APPROVED", maria.id, "Stayed for the cabinet layout"),
      entry(company.id, jake.id, kitchenJob.id, 0, "06:00", "07:30", "SUBMITTED", null, "Early setup before the crew"),
      entry(company.id, jake.id, null, -2, "10:00", "12:00", "REJECTED", maria.id, "Weekend time needs approval first"),
      entry(company.id, luis.id, helenJob.id, -5, "08:00", "12:00", "APPROVED", maria.id, "First pass on the powder room"),
      entry(company.id, jake.id, ortizJob.id, -12, "09:00", "12:00", "APPROVED", maria.id, ""),
    ],
  });
  await prisma.timeEntry.create({
    data: {
      companyId: company.id,
      userId: luis.id,
      jobId: helenJob.id,
      clockIn: at(0, "07:52"),
      status: "OPEN",
      notes: "On site for the punch list",
    },
  });

  const receiptKey = `${company.id}/receipt-seed.png`;
  await fs.promises.mkdir(path.join(uploadsRoot(), company.id), { recursive: true });
  await fs.promises.writeFile(path.join(uploadsRoot(), receiptKey), png);
  await prisma.expense.createMany({
    data: [
      {
        companyId: company.id,
        userId: jake.id,
        jobId: kitchenJob.id,
        amountCents: 48500,
        category: "Dumpster",
        vendor: "Dumpster Guys",
        description: "20-yard for the kitchen demo",
        spentOn: day(-6),
        status: "APPROVED",
        approvedById: maria.id,
        approvedAt: day(-5),
      },
      {
        companyId: company.id,
        userId: jake.id,
        jobId: kitchenJob.id,
        amountCents: 12640,
        category: "Materials",
        vendor: "Sherwin-Williams",
        description: "Cabinet touch-up paint",
        spentOn: day(0),
        receiptPath: receiptKey,
        receiptName: "sherwin.png",
        status: "SUBMITTED",
      },
      {
        companyId: company.id,
        userId: luis.id,
        amountCents: 6420,
        category: "Fuel",
        vendor: "Shell",
        description: "Truck fuel",
        spentOn: day(-2),
        status: "APPROVED",
        approvedById: maria.id,
        approvedAt: day(-1),
      },
    ],
  });
  await prisma.quoteTemplate.create({
    data: {
      companyId: company.id,
      name: "Water Heater Replacement",
      title: "Water heater replacement",
      descriptionOfWork:
        "Remove the existing tank, install a new 50-gallon gas water heater, replace the supply lines and T&P discharge, and haul away the old unit.",
      clientNotes: "Price includes permit coordination. Client provides clear access to the mechanical closet.",
      items: {
        create: [
          {
            name: "Water heater replacement",
            description: "50-gallon gas unit, installed, including haul-away of the existing tank.",
            quantity: 1,
            unitPriceCents: 100000,
            taxable: true,
            sortOrder: 0,
          },
        ],
      },
    },
  });
  await prisma.quoteTemplate.create({
    data: {
      companyId: company.id,
      name: "Primary Bath Refresh",
      title: "Primary bath refresh",
      descriptionOfWork: "Demo the wet area, install tile and fixtures, and finish with glass and paint touch-up.",
      clientNotes: "Selections for tile and fixtures are due before demo day.",
      items: {
        create: [
          {
            name: "Demo existing bath",
            description: "Protect adjacent rooms, demo finishes, and haul debris.",
            quantity: 1,
            unitPriceCents: 220000,
            taxable: true,
            sortOrder: 0,
          },
          {
            name: "Tile, installed",
            description: "Floor and wet-wall tile, thinset, grout, and seal.",
            quantity: 180,
            unitPriceCents: 1850,
            taxable: true,
            sortOrder: 1,
          },
        ],
      },
    },
  });
}

async function seedHarbor(passwordHash: string) {
  const company = await prisma.company.create({
    data: {
      name: "Harborlight Electric LLC",
      slug: "harborlight-electric",
      email: "office@harborlight.test",
      phone: "(713) 555-0194",
      website: "harborlight.test",
      addressLine: "2202 Washington Ave",
      city: "Houston",
      state: "TX",
      postalCode: "77007",
      brandColor: "#0f4c5c",
      defaultTaxPercent: 8.25,
      estimateTerms: "Estimate valid for 21 days. Permit fees are billed at cost.",
      invoiceTerms: "Due on receipt.",
      plan: "BUSINESS",
      subscriptionStatus: "PAST_DUE",
      billingMode: "STUB",
      currentPeriodEnd: day(-4),
      estimateSeq: 1502,
      invoiceSeq: 1804,
      jobSeq: 1603,
      requestSeq: 1401,
    },
  });
  const [dana, morgan, andre] = await Promise.all([
    user(company.id, "Dana Cho", "dana.cho@harborlight.test", "ADMIN", passwordHash, 0, "(713) 555-0194", "#0f4c5c"),
    user(company.id, "Morgan Lee", "morgan.lee@harborlight.test", "MANAGER", passwordHash, 4200, "(713) 555-0108", "#1d4e89"),
    user(company.id, "Andre Brooks", "andre.brooks@harborlight.test", "TECHNICIAN", passwordHash, 4500, "(713) 555-0166", "#1d4e89"),
  ]);
  await prisma.billingEvent.create({
    data: {
      companyId: company.id,
      message: "Business plan marked past due in stub mode. $124.99 for up to 20 staff users. No card was charged.",
    },
  });
  const maren = await client(company.id, "Maren Pollock", "maren.pollock@email.test", "(713) 555-0142", "");
  const marenHome = await property(company.id, maren.id, "Home", "410 Hawthorne St", "Houston", "TX", "77006");
  const owen = await client(company.id, "Owen Blake", "owen.blake@email.test", "(713) 555-0188", "");
  const owenHome = await property(company.id, owen.id, "Home", "88 W Clay St", "Houston", "TX", "77019");
  const sandra = await client(company.id, "Sandra Nguyen", "sandra.nguyen@email.test", "(713) 555-0111", "");
  const sandraHome = await property(company.id, sandra.id, "Home", "15 Bayland Ave", "Houston", "TX", "77009");

  await prisma.request.create({
    data: {
      companyId: company.id,
      clientId: sandra.id,
      propertyId: sandraHome.id,
      number: "REQ-1401",
      title: "Flickering dining lights",
      description: "Three cans flicker when the microwave runs.",
      status: "NEW",
      createdById: morgan.id,
    },
  });

  const panelLines = [
    { description: "200A panel", quantity: 1, unitPriceCents: 168000, taxable: true },
    { description: "Labor", quantity: 6, unitPriceCents: 12500, taxable: true },
    { description: "Permit", quantity: 1, unitPriceCents: 18500, taxable: false },
  ];
  const panelEstimate = await estimate(company.id, {
    clientId: maren.id,
    propertyId: marenHome.id,
    number: "EST-1502",
    title: "Panel upgrade",
    status: "CONVERTED",
    issue: -12,
    expiry: 9,
    lines: panelLines,
    totals: computeTotals({ lines: panelLines, taxPercent: 8.25, discountType: "NONE" }),
    terms: company.estimateTerms,
    authorId: morgan.id,
    approved: true,
    decisionName: "Maren Pollock",
  });
  const panelJob = await prisma.job.create({
    data: {
      companyId: company.id,
      clientId: maren.id,
      propertyId: marenHome.id,
      estimateId: panelEstimate.id,
      number: "JOB-1602",
      title: "Panel upgrade",
      status: "IN_PROGRESS",
      assignedTechnicianId: andre.id,
      createdById: morgan.id,
    },
  });
  const serviceJob = await prisma.job.create({
    data: {
      companyId: company.id,
      clientId: owen.id,
      propertyId: owenHome.id,
      number: "JOB-1603",
      title: "Breaker replacement",
      status: "COMPLETED",
      assignedTechnicianId: andre.id,
      createdById: dana.id,
    },
  });
  await visit(company.id, panelJob.id, andre.id, 0, "09:00", "13:00", "Panel day");
  const panelInvoiceLines = panelLines;
  await invoice(company.id, {
    clientId: maren.id,
    propertyId: marenHome.id,
    jobId: panelJob.id,
    estimateId: panelEstimate.id,
    number: "INV-1804",
    title: "Panel upgrade",
    status: "SENT",
    issue: -1,
    due: 5,
    lines: panelInvoiceLines,
    totals: computeTotals({ lines: panelInvoiceLines, taxPercent: 8.25, discountType: "NONE" }),
    terms: company.invoiceTerms,
    authorId: morgan.id,
    sent: true,
  });
  const serviceLines = [{ description: "Breaker and labor", quantity: 1, unitPriceCents: 28500, taxable: true }];
  await invoice(company.id, {
    clientId: owen.id,
    propertyId: owenHome.id,
    jobId: serviceJob.id,
    number: "INV-1801",
    title: "Breaker replacement",
    status: "SENT",
    issue: -9,
    due: -2,
    lines: serviceLines,
    totals: computeTotals({ lines: serviceLines, taxPercent: 8.25, discountType: "NONE" }),
    terms: company.invoiceTerms,
    authorId: dana.id,
    sent: true,
  });
  await prisma.expense.create({
    data: {
      companyId: company.id,
      userId: andre.id,
      jobId: panelJob.id,
      amountCents: 81200,
      category: "Materials",
      vendor: "Graybar",
      description: "Panel and breakers",
      spentOn: day(-2),
      status: "APPROVED",
      approvedById: morgan.id,
      approvedAt: day(-1),
    },
  });
  await prisma.timeEntry.create({
    data: entry(company.id, andre.id, panelJob.id, -1, "09:00", "13:00", "APPROVED", morgan.id, "Rough-in"),
  });
}

function user(
  companyId: string,
  name: string,
  email: string,
  role: "ADMIN" | "MANAGER" | "TECHNICIAN",
  passwordHash: string,
  hourlyCostCents: number,
  phone: string,
  color: string,
) {
  return prisma.user.create({
    data: { companyId, name, email, role, passwordHash, hourlyCostCents, phone, color },
  });
}

async function client(companyId: string, name: string, email: string, phone: string, notes: string) {
  const parts = name.trim().split(/\s+/);
  const firstName = parts[0] ?? "";
  const lastName = parts.slice(1).join(" ");
  const created = await prisma.client.create({
    data: { companyId, name, firstName, lastName, email, phone, notes, portalToken: publicToken() },
  });
  await prisma.clientContact.create({
    data: {
      companyId,
      clientId: created.id,
      firstName,
      lastName,
      isPrimary: true,
      emails: email ? { create: [{ email, label: "" }] } : undefined,
      phones: phone ? { create: [{ phone, type: "MOBILE" }] } : undefined,
    },
  });
  return created;
}

async function property(companyId: string, clientId: string, label: string, line1: string, city: string, state: string, postalCode: string) {
  const created = await prisma.property.create({ data: { companyId, clientId, label, line1, city, state, postalCode } });
  const owner = await prisma.client.findUnique({ where: { id: clientId } });
  if (owner?.billingSameAsProperty !== false) {
    await prisma.client.update({
      where: { id: clientId },
      data: { billingLine1: line1, billingCity: city, billingState: state, billingPostalCode: postalCode },
    });
  }
  return created;
}

function entry(
  companyId: string,
  userId: string,
  jobId: string | null,
  offset: number,
  start: string,
  end: string,
  status: "APPROVED" | "SUBMITTED" | "REJECTED",
  approvedById: string | null,
  notes: string,
) {
  return {
    companyId,
    userId,
    jobId,
    clockIn: at(offset, start),
    clockOut: at(offset, end),
    status,
    notes,
    approvedById,
    approvedAt: status === "SUBMITTED" ? null : day(offset + 1),
    reviewNote: status === "REJECTED" ? notes : "",
  };
}

async function visit(companyId: string, jobId: string, technicianId: string, offset: number, start: string, end: string, notes: string) {
  return prisma.visit.create({
    data: { companyId, jobId, technicianId, startsAt: at(offset, start), endsAt: at(offset, end), notes },
  });
}

async function estimate(
  companyId: string,
  input: {
    clientId: string;
    propertyId: string;
    requestId?: string;
    number: string;
    title: string;
    status: "DRAFT" | "VIEWED" | "DECLINED" | "CONVERTED";
    issue: number;
    expiry: number;
    lines: { description: string; quantity: number; unitPriceCents: number; taxable: boolean }[];
    totals: ReturnType<typeof computeTotals>;
    descriptionOfWork?: string;
    notes?: string;
    terms: string;
    authorId: string;
    discountType?: "NONE" | "PERCENT" | "FIXED";
    discountPercent?: number;
    approved?: boolean;
    declined?: boolean;
    viewed?: boolean;
    decisionName?: string;
    decisionNote?: string;
  },
) {
  return prisma.estimate.create({
    data: {
      companyId,
      clientId: input.clientId,
      propertyId: input.propertyId,
      requestId: input.requestId,
      number: input.number,
      title: input.title,
      status: input.status,
      issueDate: day(input.issue),
      expiryDate: day(input.expiry),
      taxPercent: 8.25,
      discountType: input.discountType ?? "NONE",
      discountPercent: input.discountPercent ?? 0,
      descriptionOfWork: input.descriptionOfWork ?? null,
      notes: input.notes ?? "",
      terms: input.terms,
      publicToken: publicToken(),
      subtotalCents: input.totals.subtotalCents,
      taxCents: input.totals.taxCents,
      totalCents: input.totals.totalCents,
      createdById: input.authorId,
      sentAt: input.status === "DRAFT" ? null : day(input.issue),
      viewedAt: input.viewed || input.approved ? day(input.issue + 1) : null,
      approvedAt: input.approved ? day(input.issue + 2) : null,
      declinedAt: input.declined ? day(input.issue + 2) : null,
      decisionName: input.decisionName,
      decisionNote: input.decisionNote,
      lines: {
        create: input.lines.map((line, index) => ({ ...line, sortOrder: index })),
      },
    },
  });
}

async function invoice(
  companyId: string,
  input: {
    clientId: string;
    propertyId: string;
    jobId?: string;
    estimateId?: string;
    number: string;
    title: string;
    status: "SENT" | "PARTIAL" | "PAID";
    issue: number;
    due: number;
    lines: { description: string; quantity: number; unitPriceCents: number; taxable: boolean }[];
    totals: ReturnType<typeof computeTotals>;
    terms: string;
    notes?: string;
    authorId: string;
    paidCents?: number;
    sent?: boolean;
  },
) {
  const paid = input.paidCents ?? 0;
  return prisma.invoice.create({
    data: {
      companyId,
      clientId: input.clientId,
      propertyId: input.propertyId,
      jobId: input.jobId,
      estimateId: input.estimateId,
      number: input.number,
      title: input.title,
      status: input.status,
      issueDate: day(input.issue),
      dueDate: day(input.due),
      taxPercent: 8.25,
      notes: input.notes ?? "",
      terms: input.terms,
      publicToken: publicToken(),
      subtotalCents: input.totals.subtotalCents,
      discountTotalCents: input.totals.discountTotalCents,
      taxCents: input.totals.taxCents,
      totalCents: input.totals.totalCents,
      amountPaidCents: paid,
      balanceCents: input.totals.totalCents - paid,
      sentAt: input.sent || input.status !== "PAID" ? day(input.issue) : day(input.issue),
      createdById: input.authorId,
      lines: { create: input.lines.map((line, index) => ({ ...line, sortOrder: index })) },
    },
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
