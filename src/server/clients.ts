import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  clientDisplayName,
  companyCommDefaults,
  normalizePhoneType,
  parseDayList,
  personName,
  splitPersonName,
} from "@/lib/client-identity";
import { assertCan, assertCompany, AuthError, type Viewer } from "@/lib/guards";
import { publicToken } from "@/lib/token";
import { requireActiveCompany } from "@/server/scope";

const phoneSchema = z.object({
  phone: z.string().trim().max(40),
  type: z.string().optional().default("MOBILE"),
});

const contactSchema = z.object({
  id: z.string().optional(),
  firstName: z.string().trim().max(80).optional().default(""),
  lastName: z.string().trim().max(80).optional().default(""),
  roleTitle: z.string().trim().max(80).optional().default(""),
  isPrimary: z.boolean().optional().default(false),
  emails: z.array(z.string().trim().email().or(z.literal(""))).optional().default([]),
  phones: z.array(phoneSchema).optional().default([]),
});

const clientSchema = z.object({
  name: z.string().trim().max(160).optional().default(""),
  firstName: z.string().trim().max(80).optional().default(""),
  lastName: z.string().trim().max(80).optional().default(""),
  companyName: z.string().trim().max(160).optional().default(""),
  useCompanyNameAsPrimary: z.boolean().optional().default(false),
  email: z.string().trim().email("Enter a valid email.").or(z.literal("")).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  phoneType: z.string().optional().default("MOBILE"),
  notes: z.string().max(4000).optional().default(""),
  leadSource: z.string().trim().max(120).optional().default(""),
  paymentTerms: z.string().trim().max(40).optional().nullable(),
  archived: z.boolean().optional(),
  tags: z.union([z.array(z.string()), z.string()]).optional().default([]),
  allowCardPayments: z.boolean().optional().default(true),
  billingSameAsProperty: z.boolean().optional().default(true),
  billingLine1: z.string().trim().max(160).optional().default(""),
  billingLine2: z.string().trim().max(160).optional().default(""),
  billingCity: z.string().trim().max(80).optional().default(""),
  billingState: z.string().trim().max(40).optional().default(""),
  billingPostalCode: z.string().trim().max(20).optional().default(""),
  quoteFollowUpEnabled: z.boolean().optional(),
  invoiceFollowUpEnabled: z.boolean().optional(),
  visitReminderEnabled: z.boolean().optional(),
  jobClosureFollowUpEnabled: z.boolean().optional(),
  quoteFollowUpDays: z.union([z.array(z.number()), z.string()]).optional(),
  invoiceFollowUpDays: z.union([z.array(z.number()), z.string()]).optional(),
  contacts: z.array(contactSchema).optional(),
  customFields: z.array(z.object({ key: z.string().trim().max(80), value: z.string().max(500) })).optional(),
  property: z
    .object({
      label: z.string().trim().max(80).optional().default("Service address"),
      line1: z.string().trim().max(160).optional().default(""),
      unit: z.string().trim().max(40).optional().default(""),
      city: z.string().trim().max(80).optional().default(""),
      state: z.string().trim().max(40).optional().default(""),
      postalCode: z.string().trim().max(20).optional().default(""),
      accessNotes: z.string().max(2000).optional().default(""),
    })
    .optional(),
});

const propertySchema = z.object({
  label: z.string().trim().max(80).optional().default("Service address"),
  line1: z.string().trim().min(1, "Street address is required.").max(160),
  line2: z.string().trim().max(160).optional().default(""),
  unit: z.string().trim().max(40).optional().default(""),
  city: z.string().trim().min(1, "City is required.").max(80),
  state: z.string().trim().min(2, "State is required.").max(40),
  postalCode: z.string().trim().min(3, "Postal code is required.").max(20),
  notes: z.string().max(2000).optional().default(""),
  accessNotes: z.string().max(2000).optional().default(""),
});

function tagList(value: string[] | string) {
  const raw = Array.isArray(value) ? value : value.split(",");
  return [...new Set(raw.map((item) => item.trim()).filter(Boolean))].slice(0, 20);
}

function identityFrom(data: z.infer<typeof clientSchema>) {
  let firstName = data.firstName;
  let lastName = data.lastName;
  if (!firstName && !lastName && data.name) {
    const split = splitPersonName(data.name);
    firstName = split.firstName;
    lastName = split.lastName;
  }
  const companyName = data.companyName || "";
  const useCompany = Boolean(data.useCompanyNameAsPrimary && companyName);
  if (!personName(firstName, lastName) && !companyName) {
    throw new AuthError("Enter a first or last name, or a company name.");
  }
  const name = clientDisplayName({ firstName, lastName, companyName, useCompanyNameAsPrimary: useCompany });
  return { firstName, lastName, companyName, useCompanyNameAsPrimary: useCompany, name };
}

async function syncContacts(
  companyId: string,
  clientId: string,
  input: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    phoneType: string;
    contacts?: z.infer<typeof contactSchema>[];
  },
) {
  const contacts = input.contacts?.length
    ? input.contacts
    : [
        {
          firstName: input.firstName,
          lastName: input.lastName,
          roleTitle: "",
          isPrimary: true,
          emails: input.email ? [input.email] : [],
          phones: input.phone ? [{ phone: input.phone, type: input.phoneType }] : [],
        },
      ];
  const primaryIndex = Math.max(
    0,
    contacts.findIndex((contact) => contact.isPrimary),
  );
  await prisma.clientContact.deleteMany({ where: { clientId, companyId } });
  for (const [index, contact] of contacts.entries()) {
    const emails = contact.emails.map((email) => email.trim().toLowerCase()).filter(Boolean);
    const phones = contact.phones.filter((phone) => phone.phone.trim());
    await prisma.clientContact.create({
      data: {
        companyId,
        clientId,
        firstName: contact.firstName || (index === primaryIndex ? input.firstName : ""),
        lastName: contact.lastName || (index === primaryIndex ? input.lastName : ""),
        roleTitle: contact.roleTitle || "",
        isPrimary: index === primaryIndex,
        emails: { create: emails.map((email) => ({ email, label: "" })) },
        phones: { create: phones.map((phone) => ({ phone: phone.phone.trim(), type: normalizePhoneType(phone.type) })) },
      },
    });
  }
  const primary = contacts[primaryIndex]!;
  const email = (primary.emails.find((item) => item.trim()) || input.email || "").trim().toLowerCase();
  const phoneRow = primary.phones.find((item) => item.phone.trim());
  return {
    email,
    phone: phoneRow?.phone.trim() || input.phone || "",
    phoneType: normalizePhoneType(phoneRow?.type || input.phoneType),
  };
}

export async function listClients(viewer: Viewer, query?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  const q = query?.trim();
  return prisma.client.findMany({
    where: {
      companyId,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { firstName: { contains: q, mode: "insensitive" } },
              { lastName: { contains: q, mode: "insensitive" } },
              { companyName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      properties: true,
      invoices: { select: { balanceCents: true, status: true } },
    },
    orderBy: { name: "asc" },
  });
}

export async function ensureClientPortalToken(clientId: string, companyId: string) {
  const client = await prisma.client.findFirst({ where: { id: clientId, companyId } });
  if (!client) return null;
  if (client.portalToken) return client;
  return prisma.client.update({ where: { id: client.id }, data: { portalToken: publicToken() } });
}

export async function getClient(viewer: Viewer, id: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await ensureClientPortalToken(id, companyId);
  return prisma.client.findFirst({
    where: { id, companyId },
    include: {
      properties: { orderBy: { createdAt: "asc" } },
      contacts: { include: { emails: true, phones: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
      customFields: { orderBy: { key: "asc" } },
      files: { orderBy: { createdAt: "desc" } },
      requests: { orderBy: { createdAt: "desc" } },
      estimates: { orderBy: { createdAt: "desc" } },
      jobs: { orderBy: { createdAt: "desc" } },
      invoices: { orderBy: { createdAt: "desc" } },
      company: true,
    },
  });
}

export async function saveClient(viewer: Viewer, input: unknown, id?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const data = clientSchema.parse(input);
  const identity = identityFrom(data);
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const defaults = companyCommDefaults(company);
  const payload = {
    ...identity,
    notes: data.notes || "",
    leadSource: data.leadSource || "",
    paymentTerms: data.paymentTerms || null,
    archived: data.archived === true,
    tags: tagList(data.tags),
    allowCardPayments: data.allowCardPayments !== false,
    billingSameAsProperty: data.billingSameAsProperty !== false,
    billingLine1: data.billingLine1 || "",
    billingLine2: data.billingLine2 || "",
    billingCity: data.billingCity || "",
    billingState: data.billingState || "",
    billingPostalCode: data.billingPostalCode || "",
    quoteFollowUpEnabled: data.quoteFollowUpEnabled ?? defaults.quoteFollowUpEnabled,
    invoiceFollowUpEnabled: data.invoiceFollowUpEnabled ?? defaults.invoiceFollowUpEnabled,
    visitReminderEnabled: data.visitReminderEnabled ?? defaults.visitReminderEnabled,
    jobClosureFollowUpEnabled: data.jobClosureFollowUpEnabled ?? defaults.jobClosureFollowUpEnabled,
    quoteFollowUpDays: data.quoteFollowUpDays ? parseDayList(data.quoteFollowUpDays, defaults.quoteFollowUpDays) : defaults.quoteFollowUpDays,
    invoiceFollowUpDays: data.invoiceFollowUpDays ? parseDayList(data.invoiceFollowUpDays, defaults.invoiceFollowUpDays) : defaults.invoiceFollowUpDays,
    email: (data.email || "").toLowerCase(),
    phone: data.phone || "",
    phoneType: normalizePhoneType(data.phoneType),
  };
  const client = id
    ? await prisma.client.findFirst({ where: { id, companyId } }).then(async (existing) => {
        if (!existing) return null;
        return prisma.client.update({ where: { id }, data: payload });
      })
    : await prisma.client.create({ data: { ...payload, companyId, portalToken: publicToken() } });
  if (!client) return null;
  const primary = await syncContacts(companyId, client.id, {
    firstName: identity.firstName,
    lastName: identity.lastName,
    email: payload.email,
    phone: payload.phone,
    phoneType: payload.phoneType,
    contacts: data.contacts,
  });
  if (data.customFields) {
    await prisma.clientCustomField.deleteMany({ where: { clientId: client.id } });
    const fields = data.customFields.filter((field) => field.key.trim());
    if (fields.length) {
      await prisma.clientCustomField.createMany({
        data: fields.map((field) => ({ clientId: client.id, key: field.key.trim(), value: field.value })),
      });
    }
  }
  if (!id && data.property?.line1 && data.property.city && data.property.state && data.property.postalCode) {
    await prisma.property.create({
      data: {
        companyId,
        clientId: client.id,
        label: data.property.label || "Service address",
        line1: data.property.line1,
        unit: data.property.unit || "",
        city: data.property.city,
        state: data.property.state,
        postalCode: data.property.postalCode,
        accessNotes: data.property.accessNotes || "",
      },
    });
  }
  const firstProperty = await prisma.property.findFirst({ where: { clientId: client.id }, orderBy: { createdAt: "asc" } });
  const billing =
    payload.billingSameAsProperty && firstProperty
      ? {
          billingLine1: firstProperty.line1,
          billingLine2: firstProperty.unit || firstProperty.line2,
          billingCity: firstProperty.city,
          billingState: firstProperty.state,
          billingPostalCode: firstProperty.postalCode,
        }
      : {};
  return prisma.client.update({
    where: { id: client.id },
    data: { ...primary, ...billing },
  });
}

export async function addProperty(viewer: Viewer, clientId: string, input: unknown) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const client = await prisma.client.findFirst({ where: { id: clientId, companyId } });
  if (!client) return null;
  const data = propertySchema.parse(input);
  const property = await prisma.property.create({
    data: { ...data, label: data.label || "Service address", companyId, clientId },
  });
  if (client.billingSameAsProperty) {
    const first = await prisma.property.findFirst({ where: { clientId }, orderBy: { createdAt: "asc" } });
    if (first?.id === property.id) {
      await prisma.client.update({
        where: { id: clientId },
        data: {
          billingLine1: property.line1,
          billingLine2: property.unit || property.line2,
          billingCity: property.city,
          billingState: property.state,
          billingPostalCode: property.postalCode,
        },
      });
    }
  }
  return property;
}

export async function clientOptions(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  return prisma.client.findMany({
    where: { companyId },
    include: { properties: { orderBy: { createdAt: "asc" } }, contacts: { include: { emails: true, phones: true } } },
    orderBy: { name: "asc" },
  });
}

export async function archiveClient(viewer: Viewer, id: string, archived: boolean) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const client = await prisma.client.findFirst({ where: { id, companyId } });
  if (!client) return null;
  return prisma.client.update({ where: { id }, data: { archived } });
}

export async function clientCommunications(companyId: string, clientId: string) {
  const [estimates, invoices, jobs, followUps] = await Promise.all([
    prisma.estimate.findMany({ where: { companyId, clientId }, select: { id: true, number: true } }),
    prisma.invoice.findMany({ where: { companyId, clientId }, select: { id: true, number: true } }),
    prisma.job.findMany({ where: { companyId, clientId }, select: { id: true, number: true } }),
    prisma.clientFollowUpSend.findMany({ where: { companyId, clientId }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const labels = new Map<string, string>([
    ...estimates.map((row) => [row.id, `Quote ${row.number}`] as const),
    ...invoices.map((row) => [row.id, `Invoice ${row.number}`] as const),
    ...jobs.map((row) => [row.id, `Job ${row.number}`] as const),
  ]);
  const documentIds = [...labels.keys()];
  const messages = documentIds.length
    ? await prisma.message.findMany({
        where: { companyId, documentId: { in: documentIds } },
        orderBy: { createdAt: "desc" },
        take: 80,
      })
    : [];
  const rows = [
    ...messages.map((message) => ({
      id: message.id,
      toEmail: message.toEmail,
      subject: message.subject,
      snippet: labels.get(message.documentId) || message.kind,
      status: message.status,
      createdAt: message.createdAt,
    })),
    ...followUps.map((item) => ({
      id: item.id,
      toEmail: item.toEmail,
      subject: item.kind.replaceAll("_", " ").toLowerCase(),
      snippet: labels.get(item.documentId) || item.kind,
      status: "SENT",
      createdAt: item.createdAt,
    })),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return rows;
}

export async function addClientFile(
  viewer: Viewer,
  clientId: string,
  file: { originalName: string; storageKey: string; mimeType: string },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const client = await prisma.client.findFirst({ where: { id: clientId, companyId } });
  if (!client) return null;
  return prisma.clientFile.create({
    data: {
      companyId,
      clientId,
      uploadedById: viewer.userId,
      originalName: file.originalName.slice(0, 180),
      storageKey: file.storageKey,
      mimeType: file.mimeType,
    },
  });
}

export async function clientRecipientOptions(clientId: string, companyId: string) {
  const client = await prisma.client.findFirst({
    where: { id: clientId, companyId },
    include: { contacts: { include: { emails: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] } },
  });
  if (!client) return [];
  const rows: { email: string; label: string; primary: boolean }[] = [];
  for (const contact of client.contacts) {
    const name = personName(contact.firstName, contact.lastName) || client.name;
    for (const email of contact.emails) {
      if (!email.email) continue;
      rows.push({
        email: email.email,
        label: `${name}${contact.roleTitle ? ` · ${contact.roleTitle}` : ""}`,
        primary: contact.isPrimary,
      });
    }
  }
  if (client.email && !rows.some((row) => row.email === client.email)) {
    rows.unshift({ email: client.email, label: client.name, primary: true });
  }
  return rows;
}
