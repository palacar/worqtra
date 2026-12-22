import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";

const ticketSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required.").max(160),
  contactEmail: z.string().trim().email("Enter a contact email."),
  message: z.string().trim().min(4, "Tell us how we can help.").max(4000),
});

function assertMaster(viewer: Viewer) {
  assertCan(viewer, "tenants.manage");
  if (viewer.role !== "MASTER") throw new AuthError("Only the platform master can do that.");
}

export async function submitSupportTicket(viewer: Viewer, input: unknown) {
  const companyId = assertCompany(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  const data = ticketSchema.parse(input);
  return prisma.supportTicket.create({
    data: {
      companyId,
      companyName: data.companyName,
      contactEmail: data.contactEmail.toLowerCase(),
      message: data.message,
      submittedById: viewer.userId,
    },
  });
}

export async function listSupportTickets(viewer: Viewer) {
  assertMaster(viewer);
  return prisma.supportTicket.findMany({
    include: { company: { select: { id: true, name: true, status: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
}

export async function countOpenSupportTickets(viewer: Viewer) {
  if (viewer.role !== "MASTER") return 0;
  return prisma.supportTicket.count({ where: { status: "OPEN" } });
}

export async function setSupportTicketStatus(viewer: Viewer, id: string, status: "OPEN" | "RESOLVED") {
  assertMaster(viewer);
  const ticket = await prisma.supportTicket.findUnique({ where: { id } });
  if (!ticket) throw new AuthError("That support ticket was not found.");
  return prisma.supportTicket.update({
    where: { id },
    data: { status, resolvedAt: status === "RESOLVED" ? new Date() : null },
  });
}
