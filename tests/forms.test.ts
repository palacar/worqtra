import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { can, technicianForbiddenPath } from "../src/lib/permissions";
import { createForm, saveForm, submitPublicForm } from "../src/server/forms";

const tag = `forms-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let tech: Viewer;

before(async () => {
  const passwordHash = await hash("forms-test", 4);
  const company = await prisma.company.create({
    data: { name: `Forms ${tag}`, slug: `forms-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.create({
    data: { id: `${tag}-admin`, companyId: company.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", company.id, "Theo");
});

after(async () => {
  await prisma.formSubmission.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.formField.deleteMany({ where: { form: { companyId: { in: companyIds } } } });
  await prisma.customForm.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldPhoto.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("member forms", () => {
  it("lets office staff build a form and turns a public submission into a client and request", async () => {
    assert.equal(can("TECHNICIAN", "forms.manage"), false);
    assert.equal(technicianForbiddenPath("/forms"), true);
    assert.equal(technicianForbiddenPath("/settings/forms"), true);
    const form = await createForm(admin, "Book a visit");
    const saved = await saveForm(admin, form.id, {
      name: "Book a visit",
      successMessage: "We got it.",
      notifyEmails: "",
      requestTag: "Service call",
      fields: [
        ...form.fields.map((field) => ({
          section: field.section,
          kind: field.kind,
          contactKey: field.contactKey,
          label: field.label,
          helpText: field.helpText,
          required: field.required,
          options: [],
          sortOrder: field.sortOrder,
        })),
        { section: "Job", kind: "LONG", contactKey: "", label: "What is going on?", helpText: "", required: true, options: [], sortOrder: 20 },
      ],
    });
    assert.ok(saved);
    const answers: Record<string, string> = {};
    for (const field of saved.fields) {
      if (field.contactKey === "firstName") answers[field.id] = "Riley";
      if (field.contactKey === "lastName") answers[field.id] = "Ng";
      if (field.contactKey === "email") answers[field.id] = `riley@${tag}.test`;
      if (field.contactKey === "phone") answers[field.id] = "5125550199";
      if (field.contactKey === "street") answers[field.id] = "18 Pine St";
      if (field.contactKey === "city") answers[field.id] = "Austin";
      if (field.contactKey === "state") answers[field.id] = "TX";
      if (field.contactKey === "zip") answers[field.id] = "78704";
      if (field.kind === "LONG") answers[field.id] = "Kitchen faucet drips";
    }
    const submitted = await submitPublicForm(form.id, { answers, ip: `${tag}-ip` });
    assert.equal(submitted.ok, true);
    const request = await prisma.request.findFirst({ where: { id: submitted.requestId } });
    assert.equal(request?.title, "Service call");
    assert.match(request?.description ?? "", /Kitchen faucet drips/);
    const client = await prisma.client.findFirst({ where: { id: submitted.clientId } });
    assert.equal(client?.email, `riley@${tag}.test`);
    const again = await submitPublicForm(form.id, { answers, ip: `${tag}-ip-2` });
    assert.equal(again.clientId, submitted.clientId);
    await assert.rejects(() => createForm(tech, "Nope"), /permission|cannot|Forbidden|do not/i);
  });
});
