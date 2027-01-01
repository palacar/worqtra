import { hashPassword, verifyPassword } from "@/lib/password";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { requireActiveCompany } from "@/server/scope";
import { assertSeatAvailable } from "@/server/seats";

const memberSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120),
  email: z.string().trim().email("Enter a valid email.").transform((value) => value.toLowerCase()),
  role: z.enum(["ADMIN", "MANAGER", "TECHNICIAN"]),
  password: z.string().min(10, "Use at least 10 characters.").regex(/[a-z]/, "Add a lowercase letter.").regex(/[A-Z]/, "Add an uppercase letter.").regex(/[0-9]/, "Add a number."),
  phone: z.string().max(40).optional().default(""),
  hourlyCostCents: z.number().int().min(0).max(100_000),
});

const palette = ["#9a3412", "#0f6e56", "#1d4e89", "#7c3e12", "#3f6212", "#9f1239"];

export async function listMembers(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "team.manage");
  return prisma.user.findMany({ where: { companyId }, orderBy: [{ active: "desc" }, { name: "asc" }] });
}

async function assertAdminRemains(companyId: string, userId: string, next: { active?: boolean; role?: Role }) {
  const current = await prisma.user.findFirst({ where: { id: userId, companyId } });
  if (!current) throw new AuthError("That person is not in your company.");
  const demoting = current.role === "ADMIN" && current.active && (next.active === false || (next.role && next.role !== "ADMIN"));
  if (!demoting) return current;
  const admins = await prisma.user.count({ where: { companyId, role: "ADMIN", active: true } });
  if (admins <= 1) throw new AuthError("Keep at least one active admin on the company.");
  return current;
}

export async function createMember(viewer: Viewer, input: unknown) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "team.manage");
  await requireActiveCompany(companyId, viewer);
  const data = memberSchema.parse(input);
  await assertSeatAvailable(companyId);
  const count = await prisma.user.count({ where: { companyId } });
  return prisma.user.create({
    data: {
      companyId,
      name: data.name,
      email: data.email,
      role: data.role,
      phone: data.phone || "",
      hourlyCostCents: data.hourlyCostCents,
      passwordHash: await hashPassword(data.password),
      color: palette[count % palette.length],
    },
  });
}

export async function updateMember(
  viewer: Viewer,
  userId: string,
  input: { active?: boolean; role?: Role; hourlyCostCents?: number; canEditTimesheets?: boolean; canDeleteClients?: boolean },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "team.manage");
  await requireActiveCompany(companyId, viewer);
  const current = await assertAdminRemains(companyId, userId, input);
  if (input.role === "MASTER" as Role) throw new AuthError("That role cannot be assigned here.");
  if (input.active === true && !current.active) await assertSeatAvailable(companyId);
  return prisma.user.update({
    where: { id: current.id },
    data: {
      ...(input.active !== undefined ? { active: input.active } : {}),
      ...(input.role ? { role: input.role } : {}),
      ...(input.hourlyCostCents !== undefined ? { hourlyCostCents: input.hourlyCostCents } : {}),
      ...(input.canEditTimesheets !== undefined ? { canEditTimesheets: Boolean(input.canEditTimesheets) } : {}),
      ...(input.canDeleteClients !== undefined ? { canDeleteClients: Boolean(input.canDeleteClients) } : {}),
    },
  });
}

const accountSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().max(40).optional().default(""),
  currentPassword: z.string().optional().default(""),
  newPassword: z.string().optional().default(""),
});

export async function updateOwnAccount(viewer: Viewer, input: unknown) {
  const data = accountSchema.parse(input);
  const user = await prisma.user.findUnique({ where: { id: viewer.userId } });
  if (!user) throw new AuthError("Account not found.");
  const patch: { name: string; phone: string; passwordHash?: string } = { name: data.name, phone: data.phone || "" };
  if (data.newPassword) {
    const { passwordProblem } = await import("@/lib/password-rules");
    const problem = passwordProblem(data.newPassword);
    if (problem) throw new AuthError(problem);
    const matches = await verifyPassword(data.currentPassword || "", user.passwordHash);
    if (!matches) throw new AuthError("Current password is incorrect.");
    patch.passwordHash = await hashPassword(data.newPassword);
  }
  return prisma.user.update({ where: { id: user.id }, data: patch });
}
