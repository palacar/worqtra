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
import { propertyUsageMessage } from "@/lib/property-usage";
import { publicToken } from "@/lib/token";
import { requireActiveCompany } from "@/server/scope";
import { queuePropertyGeocode } from "@/server/geocode";

const phoneSchema = z.object({
  phone: z.string().trim().max(40),
  type: z.string().optional().default("MOBILE"),
});

const emailSchema = z.union([
  z.string().trim().email().or(z.literal("")),
  z.object({
    email: z.string().trim().email().or(z.literal("")),
    label: z.string().trim().max(40).optional().default(""),
  }),
]);

const contactSchema = z.object({
  id: z.string().optional(),
  firstName: z.string().trim().max(80).optional().default(""),
  lastName: z.string().trim().max(80).optional().default(""),
  roleTitle: z.string().trim().max(80).optional().default(""),
  isPrimary: z.boolean().optional().default(false),
  emails: z.array(emailSchema).optional().default([]),
  phones: z.array(phoneSchema).optional().default([]),
});

const contactWriteSchema = contactSchema.extend({
  clientId: z.string().min(1),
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

type ContactEmailInput = z.infer<typeof emailSchema>;

function normalizeEmails(emails: ContactEmailInput[]) {
  const rows: { email: string; label: string }[] = [];
  for (const item of emails) {
    const email = (typeof item === "string" ? item : item.email).trim().toLowerCase();
    if (!email) continue;
    rows.push({ email, label: typeof item === "string" ? "" : item.label || "" });
  }
  return rows;
}

function normalizePhones(phones: { phone: string; type?: string }[]) {
  return phones
    .filter((phone) => phone.phone.trim())
    .map((phone) => ({ phone: phone.phone.trim(), type: normalizePhoneType(phone.type) }));
}

function primaryChannels(contact: { emails: ContactEmailInput[]; phones: { phone: string; type?: string }[] }, fallback: { email: string; phone: string; phoneType: string }) {
  const emails = normalizeEmails(contact.emails);
  const phones = normalizePhones(contact.phones);
  return {
    email: emails[0]?.email || fallback.email || "",
    phone: phones[0]?.phone || fallback.phone || "",
    phoneType: phones[0]?.type || normalizePhoneType(fallback.phoneType),
  };
}

async function replaceContactChannels(contactId: string, emails: ContactEmailInput[], phones: { phone: string; type?: string }[]) {
  await prisma.clientContactEmail.deleteMany({ where: { contactId } });
  await prisma.clientContactPhone.deleteMany({ where: { contactId } });
  const emailRows = normalizeEmails(emails);
  const phoneRows = normalizePhones(phones);
  if (emailRows.length) {
    await prisma.clientContactEmail.createMany({ data: emailRows.map((row) => ({ contactId, email: row.email, label: row.label })) });
  }
  if (phoneRows.length) {
    await prisma.clientContactPhone.createMany({ data: phoneRows.map((row) => ({ contactId, phone: row.phone, type: row.type })) });
  }
}

async function ensureOnePrimary(clientId: string, preferredId?: string) {
  const contacts = await prisma.clientContact.findMany({
    where: { clientId },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
  });
  if (!contacts.length) return null;
  const preferred = preferredId ? contacts.find((contact) => contact.id === preferredId) : undefined;
  const current = contacts.filter((contact) => contact.isPrimary);
  const keep = preferred ?? current[0] ?? contacts[0]!;
  if (current.length !== 1 || current[0]?.id !== keep.id) {
    await prisma.clientContact.updateMany({ where: { clientId, id: { not: keep.id } }, data: { isPrimary: false } });
    if (!keep.isPrimary) await prisma.clientContact.update({ where: { id: keep.id }, data: { isPrimary: true } });
  }
  return keep.id;
}

async function applyPrimaryToClient(clientId: string) {
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  const primary = await prisma.clientContact.findFirst({
    where: { clientId, isPrimary: true },
    include: { emails: true, phones: true },
  });
  if (!client || !primary) return client;
  const firstName = primary.firstName || client.firstName;
  const lastName = primary.lastName || client.lastName;
  return prisma.client.update({
    where: { id: clientId },
    data: {
      firstName,
      lastName,
      name: clientDisplayName({
        firstName,
        lastName,
        companyName: client.companyName,
        useCompanyNameAsPrimary: client.useCompanyNameAsPrimary,
      }),
      email: primary.emails[0]?.email || "",
      phone: primary.phones[0]?.phone || "",
      phoneType: normalizePhoneType(primary.phones[0]?.type || client.phoneType),
    },
  });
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
  options?: { replaceMissing?: boolean },
) {
  const existing = await prisma.clientContact.findMany({
    where: { clientId, companyId },
    include: { emails: true, phones: true },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
  });
  const fallbackContacts = existing.length
    ? existing.map((contact) => ({
        id: contact.id,
        firstName: contact.firstName,
        lastName: contact.lastName,
        roleTitle: contact.roleTitle,
        isPrimary: contact.isPrimary,
        emails: contact.emails.map((item) => ({ email: item.email, label: item.label })),
        phones: contact.phones.map((item) => ({ phone: item.phone, type: item.type })),
      }))
    : [
        {
          id: undefined as string | undefined,
          firstName: input.firstName,
          lastName: input.lastName,
          roleTitle: "",
          isPrimary: true,
          emails: input.email ? [input.email] : [],
          phones: input.phone ? [{ phone: input.phone, type: input.phoneType }] : [],
        },
      ];
  const contacts = input.contacts?.length ? input.contacts : fallbackContacts;
  const primaryIndex = Math.max(
    0,
    contacts.findIndex((contact) => contact.isPrimary),
  );
  const existingIds = new Set(existing.map((contact) => contact.id));
  const keepIds = new Set<string>();
  let primaryId: string | undefined;

  for (const [index, contact] of contacts.entries()) {
    const firstName = contact.firstName || (index === primaryIndex ? input.firstName : "");
    const lastName = contact.lastName || (index === primaryIndex ? input.lastName : "");
    const isPrimary = index === primaryIndex;
    const ownedId = contact.id && existingIds.has(contact.id) && !keepIds.has(contact.id) ? contact.id : undefined;
    const saved = ownedId
      ? await prisma.clientContact.update({
          where: { id: ownedId },
          data: { firstName, lastName, roleTitle: contact.roleTitle || "", isPrimary },
        })
      : await prisma.clientContact.create({
          data: {
            companyId,
            clientId,
            firstName,
            lastName,
            roleTitle: contact.roleTitle || "",
            isPrimary,
          },
        });
    await replaceContactChannels(saved.id, contact.emails, contact.phones);
    keepIds.add(saved.id);
    if (isPrimary) primaryId = saved.id;
  }

  if (options?.replaceMissing !== false) {
    const removed = existing.filter((contact) => !keepIds.has(contact.id)).map((contact) => contact.id);
    if (removed.length) {
      await prisma.clientContact.deleteMany({ where: { clientId, companyId, id: { in: removed } } });
    }
  }

  await ensureOnePrimary(clientId, primaryId);
  const primary = contacts[primaryIndex]!;
  return primaryChannels(primary, input);
}

export async function snapshotRecipient(companyId: string, clientId: string | null | undefined, email: string) {
  const toEmail = email.trim().toLowerCase();
  if (!clientId) return { toEmail, toName: "" };
  const match = await prisma.clientContactEmail.findFirst({
    where: { email: toEmail, contact: { companyId, clientId } },
    include: { contact: true },
    orderBy: { contact: { isPrimary: "desc" } },
  });
  if (match) {
    return { toEmail, toName: personName(match.contact.firstName, match.contact.lastName) };
  }
  const client = await prisma.client.findFirst({ where: { id: clientId, companyId }, select: { name: true, email: true } });
  return { toEmail, toName: client?.email === toEmail ? client.name : "" };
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
      properties: { where: { archived: false } },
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
      requests: { orderBy: { createdAt: "desc" }, include: { property: true } },
      estimates: { orderBy: { createdAt: "desc" }, include: { property: true } },
      jobs: { orderBy: { createdAt: "desc" }, include: { property: true, visits: { orderBy: { startsAt: "asc" }, take: 1 }, estimate: { select: { totalCents: true } }, lines: true } },
      invoices: { orderBy: { createdAt: "desc" }, include: { property: true, payments: { orderBy: { receivedAt: "desc" } } } },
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
    const createdProperty = await prisma.property.create({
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
    await queuePropertyGeocode(createdProperty.id);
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

export async function saveClientContact(viewer: Viewer, input: unknown) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const data = contactWriteSchema.parse(input);
  const client = await prisma.client.findFirst({ where: { id: data.clientId, companyId } });
  if (!client) throw new AuthError("That client is not in your company.");
  const existing = data.id
    ? await prisma.clientContact.findFirst({ where: { id: data.id, clientId: client.id, companyId } })
    : null;
  if (data.id && !existing) throw new AuthError("That contact is not on this client.");
  const others = await prisma.clientContact.count({ where: { clientId: client.id, ...(existing ? { id: { not: existing.id } } : {}) } });
  const makePrimary = Boolean(data.isPrimary) || others === 0 || Boolean(existing?.isPrimary && !data.isPrimary && others === 0);
  if (existing?.isPrimary && data.isPrimary === false && others > 0) {
    throw new AuthError("Make another contact primary before changing this one.");
  }
  const saved = existing
    ? await prisma.clientContact.update({
        where: { id: existing.id },
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          roleTitle: data.roleTitle || "",
          isPrimary: makePrimary || existing.isPrimary,
        },
      })
    : await prisma.clientContact.create({
        data: {
          companyId,
          clientId: client.id,
          firstName: data.firstName,
          lastName: data.lastName,
          roleTitle: data.roleTitle || "",
          isPrimary: makePrimary,
        },
      });
  await replaceContactChannels(saved.id, data.emails, data.phones);
  if (makePrimary) {
    await prisma.clientContact.updateMany({ where: { clientId: client.id, id: { not: saved.id } }, data: { isPrimary: false } });
    await prisma.clientContact.update({ where: { id: saved.id }, data: { isPrimary: true } });
  }
  await ensureOnePrimary(client.id, makePrimary ? saved.id : undefined);
  await applyPrimaryToClient(client.id);
  return prisma.clientContact.findFirstOrThrow({
    where: { id: saved.id },
    include: { emails: true, phones: true },
  });
}

export async function deleteClientContact(viewer: Viewer, clientId: string, contactId: string, options?: { promoteNext?: boolean }) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const contact = await prisma.clientContact.findFirst({ where: { id: contactId, clientId, companyId } });
  if (!contact) throw new AuthError("That contact is not on this client.");
  const remaining = await prisma.clientContact.findMany({
    where: { clientId, companyId, id: { not: contactId } },
    orderBy: { createdAt: "asc" },
  });
  if (!remaining.length) throw new AuthError("A client needs at least one contact.");
  if (contact.isPrimary) {
    if (!options?.promoteNext) throw new AuthError("Make another contact primary before deleting this one.");
    const next = remaining[0]!;
    await prisma.clientContact.update({ where: { id: next.id }, data: { isPrimary: true } });
  }
  await prisma.clientContact.delete({ where: { id: contact.id } });
  await ensureOnePrimary(clientId);
  await applyPrimaryToClient(clientId);
  return { id: contact.id };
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
  await queuePropertyGeocode(property.id);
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

export async function updateProperty(viewer: Viewer, propertyId: string, input: unknown) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const existing = await prisma.property.findFirst({ where: { id: propertyId, companyId } });
  if (!existing) return null;
  const data = propertySchema.parse(input);
  const property = await prisma.property.update({
    where: { id: existing.id },
    data: {
      ...data,
      label: data.label || "Service address",
      latitude: null,
      longitude: null,
      geocodeQuery: "",
      geocodeStatus: "",
      geocodedAt: null,
    },
  });
  await queuePropertyGeocode(property.id);
  return property;
}

export async function propertyUsage(companyId: string, propertyId: string) {
  const [requests, quotes, jobs, invoices] = await Promise.all([
    prisma.request.count({ where: { companyId, propertyId } }),
    prisma.estimate.count({ where: { companyId, propertyId } }),
    prisma.job.count({ where: { companyId, propertyId } }),
    prisma.invoice.count({ where: { companyId, propertyId } }),
  ]);
  return { requests, quotes, jobs, invoices };
}

export async function deleteProperty(viewer: Viewer, propertyId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const existing = await prisma.property.findFirst({ where: { id: propertyId, companyId } });
  if (!existing) return null;
  const usage = await propertyUsage(companyId, propertyId);
  const message = propertyUsageMessage(usage);
  if (message) throw new AuthError(message);
  await prisma.property.delete({ where: { id: existing.id } });
  return { id: existing.id, clientId: existing.clientId };
}

export async function archiveProperty(viewer: Viewer, propertyId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const existing = await prisma.property.findFirst({ where: { id: propertyId, companyId } });
  if (!existing) return null;
  return prisma.property.update({ where: { id: existing.id }, data: { archived: true } });
}

export async function clientOptions(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  return prisma.client.findMany({
    where: { companyId },
    include: { properties: { where: { archived: false }, orderBy: { createdAt: "asc" } }, contacts: { include: { emails: true, phones: true } } },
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
      toName: message.toName,
      subject: message.subject,
      snippet: labels.get(message.documentId) || message.kind,
      status: message.status,
      createdAt: message.createdAt,
    })),
    ...followUps.map((item) => ({
      id: item.id,
      toEmail: item.toEmail,
      toName: item.toName,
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
