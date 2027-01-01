import { prisma } from "@/lib/db";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { publicToken } from "@/lib/token";
import { nextNumber } from "@/server/numbers";
import { requireActiveCompany } from "@/server/scope";
import { queuePropertyGeocode } from "@/server/geocode";

export const CONTACT_FIELDS = [
  { contactKey: "firstName", label: "First name", required: true },
  { contactKey: "lastName", label: "Last name", required: true },
  { contactKey: "companyName", label: "Company name", required: false },
  { contactKey: "email", label: "Email", required: true },
  { contactKey: "phone", label: "Phone", required: true },
  { contactKey: "street", label: "Street", required: true },
  { contactKey: "unit", label: "Unit", required: false },
  { contactKey: "city", label: "City", required: true },
  { contactKey: "state", label: "State", required: true },
  { contactKey: "zip", label: "ZIP", required: true },
] as const;

export const QUESTION_KINDS = [
  "SHORT",
  "LONG",
  "DROPDOWN_MULTI",
  "DROPDOWN_SINGLE",
  "CHECKBOX",
  "RADIO",
  "NUMBER",
  "UPLOAD",
  "YESNO",
  "DATE",
] as const;

export type FormFieldInput = {
  id?: string;
  section: string;
  kind: string;
  contactKey: string;
  label: string;
  helpText: string;
  required: boolean;
  options: string[];
  sortOrder: number;
};

const hits = new Map<string, number[]>();

export function rateLimitForm(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((stamp) => now - stamp < 10 * 60 * 1000);
  if (recent.length >= 8) throw new AuthError("Too many submissions. Try again in a few minutes.");
  recent.push(now);
  hits.set(ip, recent);
}

function assertForms(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "forms.manage");
  return companyId;
}

function defaultFields(): FormFieldInput[] {
  return CONTACT_FIELDS.map((field, index) => ({
    section: "Contact information",
    kind: "CONTACT",
    contactKey: field.contactKey,
    label: field.label,
    helpText: "",
    required: field.required,
    options: [],
    sortOrder: index,
  }));
}

export async function listForms(viewer: Viewer) {
  const companyId = assertForms(viewer);
  return prisma.customForm.findMany({
    where: { companyId },
    include: { _count: { select: { submissions: true } } },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
  });
}

export async function getForm(viewer: Viewer, id: string) {
  const companyId = assertForms(viewer);
  return prisma.customForm.findFirst({
    where: { id, companyId },
    include: { fields: { orderBy: { sortOrder: "asc" } }, _count: { select: { submissions: true } } },
  });
}

export async function createForm(viewer: Viewer, name = "New form") {
  const companyId = assertForms(viewer);
  await requireActiveCompany(companyId, viewer);
  const count = await prisma.customForm.count({ where: { companyId } });
  return prisma.customForm.create({
    data: {
      companyId,
      name: name.trim() || "New form",
      publicToken: publicToken(),
      isDefault: count === 0,
      fields: { create: defaultFields().map((field) => ({ ...field, options: JSON.stringify(field.options) })) },
    },
    include: { fields: { orderBy: { sortOrder: "asc" } } },
  });
}

export async function saveForm(
  viewer: Viewer,
  id: string,
  input: {
    name: string;
    successMessage: string;
    notifyEmails: string;
    requestTag: string;
    fields: FormFieldInput[];
  },
) {
  const companyId = assertForms(viewer);
  await requireActiveCompany(companyId, viewer);
  const form = await prisma.customForm.findFirst({ where: { id, companyId } });
  if (!form) throw new AuthError("That form is not in your company.");
  const name = input.name.trim();
  if (name.length < 2) throw new AuthError("Name the form.");
  const fields = input.fields.map((field, index) => ({
    section: field.section.trim() || (field.kind === "CONTACT" ? "Contact information" : "Questions"),
    kind: field.kind === "CONTACT" || QUESTION_KINDS.includes(field.kind as (typeof QUESTION_KINDS)[number]) ? field.kind : "SHORT",
    contactKey: field.contactKey,
    label: field.label.trim() || "Question",
    helpText: field.helpText.trim(),
    required: field.required,
    options: JSON.stringify(field.options.filter(Boolean)),
    sortOrder: index,
  }));
  await prisma.$transaction([
    prisma.formField.deleteMany({ where: { formId: id } }),
    prisma.customForm.update({
      where: { id },
      data: {
        name,
        successMessage: input.successMessage.trim() || "Thanks. We received your request and will follow up shortly.",
        notifyEmails: input.notifyEmails.trim(),
        requestTag: input.requestTag.trim(),
        fields: { create: fields },
      },
    }),
  ]);
  return getForm(viewer, id);
}

export async function setDefaultForm(viewer: Viewer, id: string) {
  const companyId = assertForms(viewer);
  const form = await prisma.customForm.findFirst({ where: { id, companyId } });
  if (!form) throw new AuthError("That form is not in your company.");
  await prisma.$transaction([
    prisma.customForm.updateMany({ where: { companyId }, data: { isDefault: false } }),
    prisma.customForm.update({ where: { id }, data: { isDefault: true } }),
  ]);
}

export async function duplicateForm(viewer: Viewer, id: string) {
  const companyId = assertForms(viewer);
  const form = await prisma.customForm.findFirst({
    where: { id, companyId },
    include: { fields: { orderBy: { sortOrder: "asc" } } },
  });
  if (!form) throw new AuthError("That form is not in your company.");
  return prisma.customForm.create({
    data: {
      companyId,
      name: `${form.name} copy`,
      successMessage: form.successMessage,
      notifyEmails: form.notifyEmails,
      requestTag: form.requestTag,
      publicToken: publicToken(),
      fields: {
        create: form.fields.map((field) => ({
          section: field.section,
          kind: field.kind,
          contactKey: field.contactKey,
          label: field.label,
          helpText: field.helpText,
          required: field.required,
          options: field.options,
          sortOrder: field.sortOrder,
        })),
      },
    },
  });
}

export async function deleteForm(viewer: Viewer, id: string) {
  const companyId = assertForms(viewer);
  const form = await prisma.customForm.findFirst({ where: { id, companyId } });
  if (!form) throw new AuthError("That form is not in your company.");
  await prisma.customForm.delete({ where: { id } });
}

export async function getPublicForm(id: string) {
  const form = await prisma.customForm.findFirst({
    where: { OR: [{ id }, { publicToken: id }] },
    include: {
      fields: { orderBy: { sortOrder: "asc" } },
      company: true,
    },
  });
  if (!form || form.company.status !== "ACTIVE") return null;
  return form;
}

function answerText(value: unknown) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean).join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value ?? "").trim();
}

export async function submitPublicForm(
  formId: string,
  input: {
    honeypot?: string;
    answers: Record<string, unknown>;
    ip: string;
    files?: File[];
  },
) {
  if (input.honeypot?.trim()) return { ok: true as const, ignored: true };
  rateLimitForm(input.ip || "unknown");
  const form = await getPublicForm(formId);
  if (!form) throw new AuthError("That form is not available.");
  await requireActiveCompany(form.companyId);
  const answers = input.answers;
  for (const field of form.fields) {
    if (!field.required) continue;
    const value = answers[field.id] ?? answers[field.contactKey];
    if (field.kind === "UPLOAD") continue;
    if (!answerText(value)) throw new AuthError(`${field.label} is required.`);
  }
  const contact = Object.fromEntries(
    form.fields.filter((field) => field.kind === "CONTACT").map((field) => [field.contactKey, answerText(answers[field.id] ?? answers[field.contactKey])]),
  ) as Record<string, string>;
  const email = (contact.email || "").toLowerCase();
  const phone = contact.phone || "";
  if (!email && !phone) throw new AuthError("Add an email or phone number.");
  let client = email
    ? await prisma.client.findFirst({ where: { companyId: form.companyId, email, archived: false } })
    : null;
  if (!client && phone) {
    client = await prisma.client.findFirst({ where: { companyId: form.companyId, phone, archived: false } });
  }
  const firstName = contact.firstName || "";
  const lastName = contact.lastName || "";
  const companyName = contact.companyName || "";
  const name = [firstName, lastName].filter(Boolean).join(" ") || companyName || email || phone;
  if (!client) {
    client = await prisma.client.create({
      data: {
        companyId: form.companyId,
        name,
        firstName,
        lastName,
        companyName,
        email,
        phone,
        portalToken: publicToken(),
        leadSource: form.requestTag || form.name,
      },
    });
  }
  let propertyId: string | null = null;
  if (contact.street && contact.city && contact.state && contact.zip) {
    const existing = await prisma.property.findFirst({
      where: { companyId: form.companyId, clientId: client.id, line1: contact.street, postalCode: contact.zip },
    });
    const property =
      existing ??
      (await prisma.property.create({
        data: {
          companyId: form.companyId,
          clientId: client.id,
          label: "Service address",
          line1: contact.street,
          unit: contact.unit || "",
          city: contact.city,
          state: contact.state,
          postalCode: contact.zip,
        },
      }));
    propertyId = property.id;
    if (!existing) await queuePropertyGeocode(property.id);
  }
  const author = await prisma.user.findFirst({
    where: { companyId: form.companyId, active: true, role: { in: ["ADMIN", "MANAGER"] } },
    orderBy: { createdAt: "asc" },
  });
  if (!author) throw new AuthError("This company cannot receive requests right now.");
  const lines = form.fields
    .filter((field) => field.kind !== "CONTACT")
    .map((field) => `${field.label}: ${answerText(answers[field.id]) || "—"}`);
  const description = [`Submitted from ${form.name}.`, form.requestTag ? `Type: ${form.requestTag}` : "", ...lines].filter(Boolean).join("\n");
  const request = await prisma.request.create({
    data: {
      companyId: form.companyId,
      clientId: client.id,
      propertyId,
      number: await nextNumber(form.companyId, "request"),
      title: form.requestTag || form.name,
      description,
      contactName: name,
      contactPhone: phone,
      contactEmail: email,
      status: "NEW",
      createdById: author.id,
    },
  });
  if (input.files?.length) {
    const { saveUpload } = await import("@/lib/storage");
    for (const file of input.files.slice(0, 8)) {
      if (!file.size) continue;
      const storageKey = await saveUpload(form.companyId, file, {
        prefix: "form",
        maxBytes: 8 * 1024 * 1024,
        allowed: ["image/png", "image/jpeg", "image/webp"],
      });
      await prisma.fieldPhoto.create({
        data: {
          companyId: form.companyId,
          requestId: request.id,
          uploadedById: author.id,
          category: "OTHER",
          caption: "Form upload",
          storageKey,
          mimeType: file.type,
          originalName: file.name || "photo.jpg",
        },
      });
    }
  }
  await prisma.formSubmission.create({
    data: {
      formId: form.id,
      companyId: form.companyId,
      clientId: client.id,
      requestId: request.id,
      answers: JSON.stringify(answers),
    },
  });
  const { notifyUsers, officeRecipients } = await import("@/server/notifications");
  const recipients = await officeRecipients(form.companyId, author.id);
  await notifyUsers({
    companyId: form.companyId,
    userIds: recipients.map((user) => user.id),
    event: "requestReceived",
    title: `New ${form.name} submission`,
    body: `${name} sent ${form.name}.`,
    href: `/requests/${request.id}`,
  });
  const extras = form.notifyEmails
    .split(/[,\s]+/)
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.includes("@"));
  if (extras.length) {
    const { deliverEmail } = await import("@/lib/mail");
    for (const to of extras) {
      await deliverEmail({
        to,
        subject: `New ${form.name} from ${name}`,
        text: description,
        html: `<p>${description.replace(/\n/g, "<br/>")}</p>`,
        fromName: form.company.name,
      });
    }
  }
  return { ok: true as const, requestId: request.id, clientId: client.id, successMessage: form.successMessage };
}
