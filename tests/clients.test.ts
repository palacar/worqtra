import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { clientDisplayName, clientCommSettings } from "../src/lib/client-identity";
import { dueDateForTerms, resolvedPaymentTerms } from "../src/lib/payment-terms";
import { clientLines, propertyLines } from "../src/lib/present";
import { addProperty, archiveProperty, clientRecipientOptions, deleteClientContact, deleteProperty, getClient, saveClient, saveClientContact, snapshotRecipient } from "../src/server/clients";
import { deleteClient } from "../src/server/client-delete";
import { saveRequest } from "../src/server/requests";
import { canDeleteClients } from "../src/lib/guards";
import fs from "node:fs";
import path from "node:path";
import { uploadsRoot } from "../src/lib/storage";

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
  await prisma.clientDeletionLog.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.message.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.clientContact.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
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

  it("keeps contact IDs stable and deletes only removed contacts", async () => {
    const saved = await saveClient(admin, {
      firstName: "Morgan",
      lastName: "Ellis",
      email: "morgan@stable.test",
      contacts: [
        { firstName: "Morgan", lastName: "Ellis", isPrimary: true, emails: ["morgan@stable.test"], phones: [{ phone: "5125550101", type: "MOBILE" }] },
        { firstName: "Riley", lastName: "Chen", roleTitle: "Billing", isPrimary: false, emails: [{ email: "riley@stable.test", label: "Work" }], phones: [{ phone: "5125550102", type: "WORK" }] },
        { firstName: "Sam", lastName: "Patel", roleTitle: "Facilities", isPrimary: false, emails: ["sam@stable.test"], phones: [] },
        { firstName: "Jordan", lastName: "Hale", roleTitle: "Owner", isPrimary: false, emails: ["jordan@stable.test"], phones: [] },
      ],
    });
    assert.ok(saved);
    const first = await getClient(admin, saved.id);
    assert.equal(first?.contacts.length, 4);
    const ids = first!.contacts.map((contact) => contact.id);
    const riley = first!.contacts.find((contact) => contact.firstName === "Riley")!;
    const jordan = first!.contacts.find((contact) => contact.firstName === "Jordan")!;
    await saveClient(
      admin,
      {
        firstName: "Morgan",
        lastName: "Ellis",
        email: "morgan@stable.test",
        contacts: first!.contacts
          .filter((contact) => contact.id !== jordan.id)
          .map((contact) => ({
            id: contact.id,
            firstName: contact.id === riley.id ? "Riley" : contact.firstName,
            lastName: contact.id === riley.id ? "Chen-Lopez" : contact.lastName,
            roleTitle: contact.roleTitle,
            isPrimary: contact.isPrimary,
            emails: contact.emails.map((item) => ({ email: item.email, label: item.label })),
            phones: contact.phones.map((item) => ({ phone: item.phone, type: item.type })),
          })),
      },
      saved.id,
    );
    const second = await getClient(admin, saved.id);
    assert.equal(second?.contacts.length, 3);
    assert.deepEqual(
      second!.contacts.map((contact) => contact.id).sort(),
      ids.filter((id) => id !== jordan.id).sort(),
    );
    assert.equal(second?.contacts.find((contact) => contact.id === riley.id)?.lastName, "Chen-Lopez");
    assert.equal(second?.contacts.filter((contact) => contact.isPrimary).length, 1);
  });

  it("blocks deleting the primary contact until another is primary, then keeps send history", async () => {
    const saved = await saveClient(admin, {
      firstName: "Avery",
      lastName: "Ng",
      email: "avery@stable.test",
      contacts: [
        { firstName: "Avery", lastName: "Ng", isPrimary: true, emails: ["avery@stable.test"], phones: [] },
        { firstName: "Blair", lastName: "Ortiz", isPrimary: false, emails: ["blair@stable.test"], phones: [] },
      ],
    });
    assert.ok(saved);
    const loaded = await getClient(admin, saved.id);
    const primary = loaded!.contacts.find((contact) => contact.isPrimary)!;
    const other = loaded!.contacts.find((contact) => !contact.isPrimary)!;
    await assert.rejects(() => deleteClientContact(admin, saved.id, primary.id), /primary/);
    const snapshot = await snapshotRecipient(admin.companyId!, saved.id, "avery@stable.test");
    assert.equal(snapshot.toName, "Avery Ng");
    const message = await prisma.message.create({
      data: {
        companyId: admin.companyId!,
        kind: "ESTIMATE",
        documentId: "history-doc",
        toEmail: snapshot.toEmail,
        toName: snapshot.toName,
        subject: "Quote",
        status: "SENT",
      },
    });
    await saveClientContact(admin, {
      clientId: saved.id,
      id: other.id,
      firstName: "Blair",
      lastName: "Ortiz",
      roleTitle: "Billing",
      isPrimary: true,
      emails: [{ email: "blair@stable.test", label: "Work" }],
      phones: [],
    });
    await deleteClientContact(admin, saved.id, primary.id);
    const after = await getClient(admin, saved.id);
    assert.equal(after?.contacts.length, 1);
    assert.equal(after?.contacts[0]?.id, other.id);
    assert.equal(after?.contacts[0]?.isPrimary, true);
    const kept = await prisma.message.findUniqueOrThrow({ where: { id: message.id } });
    assert.equal(kept.toEmail, "avery@stable.test");
    assert.equal(kept.toName, "Avery Ng");
    await prisma.message.delete({ where: { id: message.id } });
  });

  it("lets managers edit contacts and blocks technicians", async () => {
    const passwordHash = await hash("clients-pass", 4);
    const managerUser = await prisma.user.create({
      data: { companyId: admin.companyId!, name: "Mo", email: `mo@${tag}.test`, passwordHash, role: "MANAGER" },
    });
    const techUser = await prisma.user.create({
      data: { companyId: admin.companyId!, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    });
    const manager = { ...admin, userId: managerUser.id, role: "MANAGER" as const, name: "Mo", email: managerUser.email };
    const tech = { ...admin, userId: techUser.id, role: "TECHNICIAN" as const, name: "Ty", email: techUser.email };
    const saved = await saveClient(admin, { firstName: "Casey", lastName: "Brooks", email: "casey@stable.test" });
    assert.ok(saved);
    const contact = await saveClientContact(manager, {
      clientId: saved.id,
      firstName: "Drew",
      lastName: "Shaw",
      roleTitle: "Site",
      isPrimary: false,
      emails: [{ email: "drew@stable.test", label: "Mobile" }],
      phones: [{ phone: "5125550199", type: "MOBILE" }],
    });
    assert.equal(contact.firstName, "Drew");
    await assert.rejects(() => saveClientContact(tech, { clientId: saved.id, firstName: "Nope", emails: [], phones: [] }), /role cannot|access|Forbidden|permission/i);
    await assert.rejects(() => deleteClientContact(tech, saved.id, contact.id), /role cannot|access|Forbidden|permission/i);
  });

  it("lets admins delete a client and cascade related records, and blocks technicians and default managers", async () => {
    const passwordHash = await hash("clients-pass", 4);
    const managerUser = await prisma.user.create({
      data: { companyId: admin.companyId!, name: "Morgan", email: `morgan-del@${tag}.test`, passwordHash, role: "MANAGER" },
    });
    const techUser = await prisma.user.create({
      data: { companyId: admin.companyId!, name: "Tess", email: `tess-del@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    });
    const manager = { ...admin, userId: managerUser.id, role: "MANAGER" as const, name: "Morgan", email: managerUser.email, canDeleteClients: false };
    const tech = { ...admin, userId: techUser.id, role: "TECHNICIAN" as const, name: "Tess", email: techUser.email };
    assert.equal(canDeleteClients(admin), true);
    assert.equal(canDeleteClients(manager), false);
    assert.equal(canDeleteClients({ ...manager, canDeleteClients: true }), true);
    assert.equal(canDeleteClients(tech), false);

    const saved = await saveClient(admin, {
      firstName: "Pat",
      lastName: "Nguyen",
      email: "pat@delete.test",
      property: { label: "Home", line1: "10 Oak St", city: "Austin", state: "TX", postalCode: "78701" },
    });
    assert.ok(saved);
    const property = await prisma.property.findFirstOrThrow({ where: { clientId: saved.id } });
    const request = await saveRequest(admin, { clientId: saved.id, propertyId: property.id, title: "Leaky faucet" });
    assert.ok(request);
    const key = `${admin.companyId}/client-delete-${Date.now()}.txt`;
    const full = path.join(uploadsRoot(), key);
    await fs.promises.mkdir(path.dirname(full), { recursive: true });
    await fs.promises.writeFile(full, "client file");
    await prisma.clientFile.create({
      data: {
        companyId: admin.companyId!,
        clientId: saved.id,
        uploadedById: admin.userId,
        originalName: "note.txt",
        storageKey: key,
        mimeType: "text/plain",
      },
    });

    await assert.rejects(() => deleteClient(tech, saved.id), /Forbidden/);
    await assert.rejects(() => deleteClient(manager, saved.id), /Forbidden/);
    const deleted = await deleteClient(admin, saved.id);
    assert.equal(deleted.name, "Pat Nguyen");
    assert.equal(await prisma.client.findUnique({ where: { id: saved.id } }), null);
    assert.equal(await prisma.property.count({ where: { clientId: saved.id } }), 0);
    assert.equal(await prisma.request.count({ where: { clientId: saved.id } }), 0);
    assert.equal(await prisma.clientContact.count({ where: { clientId: saved.id } }), 0);
    assert.equal(fs.existsSync(full), false);
    const log = await prisma.clientDeletionLog.findFirst({ where: { clientId: saved.id } });
    assert.equal(log?.clientName, "Pat Nguyen");
    assert.equal(log?.actorUserId, admin.userId);

    const allowed = await saveClient(admin, { firstName: "Quinn", lastName: "Able", email: "quinn@delete.test" });
    assert.ok(allowed);
    await deleteClient({ ...manager, canDeleteClients: true }, allowed.id);
    assert.equal(await prisma.client.findUnique({ where: { id: allowed.id } }), null);
  });

  it("blocks deleting a used property and lets office staff archive it instead", async () => {
    const saved = await saveClient(admin, {
      firstName: "Riley",
      lastName: "Chen",
      email: "riley@property.test",
      property: { label: "Home", line1: "44 Pine St", city: "Austin", state: "TX", postalCode: "78702" },
    });
    assert.ok(saved);
    const used = await prisma.property.findFirstOrThrow({ where: { clientId: saved.id } });
    const extra = await addProperty(admin, saved.id, { line1: "90 Oak Ave", city: "Austin", state: "TX", postalCode: "78703" });
    assert.ok(extra);
    await saveRequest(admin, { clientId: saved.id, propertyId: used.id, title: "Fence repair" });
    await assert.rejects(() => deleteProperty(admin, used.id), /used on 1 request/);
    const archived = await archiveProperty(admin, used.id);
    assert.equal(archived?.archived, true);
    const loaded = await getClient(admin, saved.id);
    assert.equal(loaded?.properties.some((property) => property.id === used.id && property.archived), true);
    const options = await prisma.property.findMany({ where: { clientId: saved.id, archived: false } });
    assert.equal(options.some((property) => property.id === used.id), false);
    const deleted = await deleteProperty(admin, extra.id);
    assert.equal(deleted?.id, extra.id);
    const tech = { ...admin, role: "TECHNICIAN" as const };
    await assert.rejects(() => archiveProperty(tech, used.id), /role cannot|access|Forbidden|permission/i);
  });

  it("computes invoice due dates from payment terms", () => {
    assert.equal(dueDateForTerms("2027-01-10", "NET_15"), "2027-01-25");
    assert.equal(dueDateForTerms("2027-01-10", "DUE_ON_RECEIPT"), "2027-01-10");
    assert.equal(dueDateForTerms("2027-01-10", "END_OF_MONTH"), "2027-01-31");
    assert.equal(resolvedPaymentTerms(null, "NET_45"), "NET_45");
    assert.equal(resolvedPaymentTerms("NET_7", "NET_30"), "NET_7");
  });
});
