import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { clientDisplayName, clientCommSettings } from "../src/lib/client-identity";
import { dueDateForTerms, resolvedPaymentTerms } from "../src/lib/payment-terms";
import { clientLines, propertyLines } from "../src/lib/present";
import { addProperty, clientRecipientOptions, getClient, saveClient } from "../src/server/clients";

const tag = `clients-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, companyId: string, name: string): Viewer {
  return { userId, role: "ADMIN", companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;

before(async () => {
  const passwordHash = await hash("clients-pass", 4);
  const company = await prisma.company.create({
    data: {
      name: `Clients ${tag}`,
      slug: `clients-${tag}`,
      email: `office@${tag}.test`,
      subscriptionStatus: "ACTIVE",
      quoteFollowUpEnabled: true,
      quoteFollowUpDays: [3, 7, 14],
    },
  });
  companyIds.push(company.id);
  const user = await prisma.user.create({
    data: { companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  admin = viewer(user.id, company.id, "Ada");
});

after(async () => {
  await prisma.clientContact.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("client identity and documents", () => {
  it("requires a person or company name and can show the company as the display name", async () => {
    await assert.rejects(() => saveClient(admin, { email: "none@example.com" }), /first or last name, or a company name/);
    const saved = await saveClient(admin, {
      firstName: "Morgan",
      lastName: "Ellis",
      companyName: "Westlake Dental",
      useCompanyNameAsPrimary: true,
      email: "office@westlake.test",
      phone: "5125552400",
      phoneType: "WORK",
      contacts: [
        {
          firstName: "Morgan",
          lastName: "Ellis",
          roleTitle: "Office manager",
          isPrimary: true,
          emails: ["office@westlake.test", "morgan@westlake.test"],
          phones: [
            { phone: "5125552400", type: "WORK" },
            { phone: "5125552401", type: "MOBILE" },
          ],
        },
        {
          firstName: "Riley",
          lastName: "Chen",
          roleTitle: "Billing",
          isPrimary: false,
          emails: ["billing@westlake.test"],
          phones: [{ phone: "5125552499", type: "MAIN" }],
        },
      ],
      billingSameAsProperty: false,
      billingLine1: "100 Congress Ave",
      billingCity: "Austin",
      billingState: "TX",
      billingPostalCode: "78701",
      leadSource: "Referral",
      tags: "Commercial, Net 30",
      customFields: [{ key: "Account", value: "WD-19" }],
      property: {
        label: "Clinic",
        line1: "800 W 6th St",
        city: "Austin",
        state: "TX",
        postalCode: "78703",
      },
    });
    assert.ok(saved);
    assert.equal(saved.name, "Westlake Dental");
    assert.equal(clientDisplayName(saved), "Westlake Dental");
    const loaded = await getClient(admin, saved.id);
    assert.equal(loaded?.contacts.length, 2);
    assert.equal(loaded?.contacts.find((contact) => contact.isPrimary)?.emails.length, 2);
    const recipients = await clientRecipientOptions(saved.id, admin.companyId!);
    assert.equal(recipients.some((row) => row.email === "billing@westlake.test"), true);
    assert.equal(recipients.find((row) => row.email === "office@westlake.test")?.primary, true);
    const billTo = clientLines(loaded!);
    assert.equal(billTo.includes("Westlake Dental"), true);
    assert.equal(billTo.includes("Billing address"), true);
    assert.equal(billTo.includes("100 Congress Ave"), true);
    const site = propertyLines(loaded!.properties[0]!);
    assert.equal(site.includes("800 W 6th St"), true);
    assert.equal(site.includes("100 Congress Ave"), false);
  });

  it("copies the first property into billing and keeps communication defaults", async () => {
    const saved = await saveClient(admin, {
      firstName: "Elena",
      lastName: "Vasquez",
      email: "elena@example.com",
      quoteFollowUpEnabled: false,
    });
    assert.ok(saved);
    await addProperty(admin, saved.id, {
      label: "Home",
      line1: "1842 Maple Ridge Rd",
      city: "Austin",
      state: "TX",
      postalCode: "78745",
    });
    const loaded = await getClient(admin, saved.id);
    assert.equal(loaded?.billingLine1, "1842 Maple Ridge Rd");
    const company = await prisma.company.findUniqueOrThrow({ where: { id: admin.companyId! } });
    const settings = clientCommSettings(company, loaded!);
    assert.equal(settings.quoteFollowUpEnabled, false);
    assert.deepEqual(settings.quoteFollowUpDays, [3, 7, 14]);
  });

  it("computes invoice due dates from payment terms", () => {
    assert.equal(dueDateForTerms("2027-01-10", "NET_15"), "2027-01-25");
    assert.equal(dueDateForTerms("2027-01-10", "DUE_ON_RECEIPT"), "2027-01-10");
    assert.equal(dueDateForTerms("2027-01-10", "END_OF_MONTH"), "2027-01-31");
    assert.equal(resolvedPaymentTerms(null, "NET_45"), "NET_45");
    assert.equal(resolvedPaymentTerms("NET_7", "NET_30"), "NET_7");
  });
});
