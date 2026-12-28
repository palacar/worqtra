import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { publicToken } from "@/lib/token";
import { requireActiveCompany } from "@/server/scope";

const clientSchema = z.object({
  name: z.string().trim().min(1, "Client name is required.").max(160),
  companyName: z.string().trim().max(160).optional().default(""),
  email: z.string().trim().email("Enter a valid email.").or(z.literal("")).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  notes: z.string().max(4000).optional().default(""),
  allowCardPayments: z.boolean().optional().default(true),
});

const propertySchema = z.object({
  label: z.string().trim().max(80).optional().default("Service address"),
  line1: z.string().trim().min(1, "Street address is required.").max(160),
  line2: z.string().trim().max(160).optional().default(""),
  city: z.string().trim().min(1, "City is required.").max(80),
  state: z.string().trim().min(2, "State is required.").max(40),
  postalCode: z.string().trim().min(3, "Postal code is required.").max(20),
  notes: z.string().max(2000).optional().default(""),
});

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
      requests: { orderBy: { createdAt: "desc" } },
      estimates: { orderBy: { createdAt: "desc" } },
      jobs: { orderBy: { createdAt: "desc" } },
      invoices: { orderBy: { createdAt: "desc" } },
    },
  });
}

export async function saveClient(viewer: Viewer, input: unknown, id?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const data = clientSchema.parse(input);
  const payload = {
    name: data.name,
    companyName: data.companyName || "",
    email: (data.email || "").toLowerCase(),
    phone: data.phone || "",
    notes: data.notes || "",
    allowCardPayments: data.allowCardPayments !== false,
  };
  if (id) {
    const existing = await prisma.client.findFirst({ where: { id, companyId } });
    if (!existing) return null;
    return prisma.client.update({ where: { id }, data: payload });
  }
  return prisma.client.create({ data: { ...payload, companyId, portalToken: publicToken() } });
}

export async function addProperty(viewer: Viewer, clientId: string, input: unknown) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "clients.manage");
  await requireActiveCompany(companyId, viewer);
  const client = await prisma.client.findFirst({ where: { id: clientId, companyId } });
  if (!client) return null;
  const data = propertySchema.parse(input);
  return prisma.property.create({
    data: { ...data, label: data.label || "Service address", companyId, clientId },
  });
}

export async function clientOptions(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  return prisma.client.findMany({
    where: { companyId },
    include: { properties: { orderBy: { label: "asc" } } },
    orderBy: { name: "asc" },
  });
}
