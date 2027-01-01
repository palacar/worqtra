import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateKeyToNoonUtc } from "@/lib/dates";
import { assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { nextNumber } from "@/server/numbers";
import { requireActiveCompany, requireClient, resolvePropertyId } from "@/server/scope";

const requestSchema = z.object({
  clientId: z.string().min(1),
  propertyId: z.string().nullable().optional().transform((value) => value || null),
  title: z.string().trim().min(1, "Add a title.").max(160),
  description: z.string().max(4000).optional().default(""),
  preferredDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .transform((value) => value || null),
  status: z.enum(["NEW", "ASSESSED", "QUOTED", "CONVERTED", "CLOSED", "LOST"]).optional(),
  number: z.string().trim().max(40).optional(),
});

export async function listRequests(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "pipeline.view");
  return prisma.request.findMany({
    where: { companyId },
    include: { client: true, property: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function technicianSeesRequest(companyId: string, requestId: string, userId: string) {
  const visit = await prisma.visit.findFirst({
    where: { companyId, requestId, technicianId: userId, status: { not: "CANCELED" } },
    select: { id: true },
  });
  return Boolean(visit);
}

export async function getRequest(viewer: Viewer, id: string) {
  const companyId = assertCompany(viewer);
  if (viewer.role === "TECHNICIAN") {
    const allowed = await technicianSeesRequest(companyId, id, viewer.userId);
    if (!allowed) return null;
  } else {
    assertCan(viewer, "pipeline.view");
  }
  return prisma.request.findFirst({
    where: { id, companyId },
    include: { client: true, property: true, estimates: { orderBy: { createdAt: "desc" } }, jobs: true },
  });
}

export async function saveRequest(viewer: Viewer, input: unknown, id?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "pipeline.write");
  await requireActiveCompany(companyId, viewer);
  const data = requestSchema.parse(input);
  await requireClient(companyId, data.clientId);
  const propertyId = await resolvePropertyId(companyId, data.clientId, data.propertyId);
  const payload = {
    clientId: data.clientId,
    propertyId,
    title: data.title,
    description: data.description || "",
    preferredDate: data.preferredDate ? dateKeyToNoonUtc(data.preferredDate) : null,
    ...(data.status ? { status: data.status } : {}),
  };
  if (id) {
    const existing = await prisma.request.findFirst({ where: { id, companyId } });
    if (!existing) return null;
    return prisma.request.update({ where: { id }, data: payload });
  }
  const number = await nextNumber(companyId, "request");
  return prisma.request.create({
    data: { ...payload, status: data.status ?? "NEW", companyId, number, createdById: viewer.userId },
  });
}
