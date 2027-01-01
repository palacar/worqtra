import { prisma } from "@/lib/db";
import { AuthError, assertCompany, type Viewer } from "@/lib/guards";

export async function requireActiveCompany(companyId: string, viewer?: Viewer) {
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  if (company.status !== "ACTIVE") {
    if (viewer?.supportMode && viewer.role === "MASTER" && viewer.companyId === companyId) return company;
    throw new AuthError("This company is suspended. Reach out to Worqtra. New requests, quotes, jobs, and invoices cannot be created.");
  }
  return company;
}

export async function companyIsSuspended(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { status: true } });
  return company?.status === "SUSPENDED";
}

export async function createsBlocked(viewer: Viewer) {
  if (!viewer.companyId || viewer.supportMode) return false;
  return companyIsSuspended(viewer.companyId);
}

export async function requireClient(companyId: string, clientId: string) {
  const client = await prisma.client.findFirst({ where: { id: clientId, companyId } });
  if (!client) throw new AuthError("That client is not in your company.");
  return client;
}

export async function requireProperty(companyId: string, clientId: string, propertyId: string | null) {
  if (propertyId) {
    const property = await prisma.property.findFirst({ where: { id: propertyId, companyId, clientId } });
    if (!property) throw new AuthError("Choose one of your properties.");
    return property;
  }
  return prisma.property.findFirst({ where: { companyId, clientId }, orderBy: { createdAt: "asc" } });
}

export async function resolvePropertyId(companyId: string, clientId: string, propertyId?: string | null) {
  const property = await requireProperty(companyId, clientId, propertyId || null);
  return property?.id ?? null;
}

export function technicianSeesJob(
  job: {
    assignedTechnicianId: string | null;
    visits: { technicianId: string | null }[];
    timeEntries?: { userId: string }[];
  },
  userId: string,
) {
  if (job.assignedTechnicianId === userId) return true;
  if (job.visits.some((visit) => visit.technicianId === userId)) return true;
  if (job.timeEntries?.some((entry) => entry.userId === userId)) return true;
  return false;
}

export async function requireJob(viewer: Viewer, jobId: string) {
  const companyId = assertCompany(viewer);
  const job = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    include: {
      visits: { select: { technicianId: true } },
      timeEntries: { select: { userId: true } },
    },
  });
  if (!job) throw new AuthError("That job is not in your company.");
  if (viewer.role === "TECHNICIAN" && !technicianSeesJob(job, viewer.userId)) {
    throw new AuthError("That job is not assigned to you.");
  }
  return job;
}

export function decimalToNumber(value: { toString(): string } | number) {
  return Number(value);
}
