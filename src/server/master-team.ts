import { randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { AuthError, assertMasterAbility, ForbiddenError, type Viewer } from "@/lib/guards";
import { DEFAULT_MASTER_PERMISSIONS, parseMasterPermissions, resolveMasterPermissions, type MasterPermissions } from "@/lib/master-permissions";
import { hashPassword } from "@/lib/password";
import { issuePasswordSetupToken } from "@/server/password-reset";

function assertTeamManager(viewer: Viewer) {
  assertMasterAbility(viewer, "manageTeam");
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

async function activeMasterCount() {
  return prisma.user.count({ where: { role: "MASTER", active: true } });
}

async function loadMaster(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== "MASTER") throw new AuthError("That Master Admin was not found.");
  return user;
}

function assertOwnerUntouchable(user: { isMasterOwner: boolean }) {
  if (user.isMasterOwner) throw new ForbiddenError("The Owner Master Admin cannot be changed.");
}

function publicMaster(user: {
  id: string;
  name: string;
  email: string;
  active: boolean;
  createdAt: Date;
  isMasterOwner: boolean;
  masterPermissions: unknown;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    active: user.active,
    createdAt: user.createdAt,
    isMasterOwner: user.isMasterOwner,
    masterPermissions: resolveMasterPermissions(user),
  };
}

export async function listMasterUsers(viewer: Viewer) {
  assertTeamManager(viewer);
  const users = await prisma.user.findMany({
    where: { role: "MASTER" },
    select: { id: true, name: true, email: true, active: true, createdAt: true, isMasterOwner: true, masterPermissions: true },
    orderBy: [{ isMasterOwner: "desc" }, { active: "desc" }, { name: "asc" }],
  });
  return users.map(publicMaster);
}

export async function createMasterUser(
  viewer: Viewer,
  input: { name: string; email: string; masterPermissions?: Partial<MasterPermissions> | null },
) {
  assertTeamManager(viewer);
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  if (!name) throw new AuthError("Add the Master Admin's full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError("Enter a valid email address.");
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new AuthError("That email is already in use.");
  const masterPermissions = parseMasterPermissions({ ...DEFAULT_MASTER_PERMISSIONS, ...(input.masterPermissions ?? {}) });
  const user = await prisma.user.create({
    data: {
      name,
      email,
      role: "MASTER",
      companyId: null,
      isMasterOwner: false,
      masterPermissions,
      passwordHash: await hashPassword(randomBytes(32).toString("hex")),
    },
  });
  const invite = await issuePasswordSetupToken(user, { invite: true });
  return { user: publicMaster(user), inviteSent: invite.sent, token: invite.token };
}

export async function updateMasterPermissions(viewer: Viewer, userId: string, permissions: Partial<MasterPermissions>) {
  assertTeamManager(viewer);
  const user = await loadMaster(userId);
  assertOwnerUntouchable(user);
  const masterPermissions = parseMasterPermissions({ ...resolveMasterPermissions(user), ...permissions });
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { masterPermissions },
  });
  return publicMaster(updated);
}

export async function resendMasterInvite(viewer: Viewer, userId: string) {
  assertTeamManager(viewer);
  const user = await loadMaster(userId);
  if (!user.active) throw new AuthError("Reactivate this Master Admin before sending a password link.");
  const invite = await issuePasswordSetupToken(user, { invite: true });
  return { ok: true as const, inviteSent: invite.sent, token: invite.token };
}

export async function setMasterUserActive(viewer: Viewer, userId: string, active: boolean) {
  assertTeamManager(viewer);
  const user = await loadMaster(userId);
  assertOwnerUntouchable(user);
  if (!active) {
    if (user.id === viewer.userId) throw new AuthError("You cannot deactivate your own Master account.");
    if (user.active && (await activeMasterCount()) <= 1) throw new AuthError("Keep at least one active Master Admin.");
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { active: false, sessionEpoch: { increment: 1 } },
    });
    return publicMaster(updated);
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { active: true },
  });
  return publicMaster(updated);
}

export async function deleteMasterUser(viewer: Viewer, userId: string) {
  assertTeamManager(viewer);
  const user = await loadMaster(userId);
  assertOwnerUntouchable(user);
  if (user.id === viewer.userId) throw new AuthError("You cannot remove your own Master account.");
  if (user.active && (await activeMasterCount()) <= 1) throw new AuthError("Keep at least one active Master Admin.");
  await prisma.$transaction(async (tx) => {
    await tx.workOpportunity.updateMany({ where: { createdByUserId: user.id }, data: { createdByUserId: viewer.userId } });
    await tx.workOpportunityMessage.updateMany({ where: { senderUserId: user.id }, data: { senderUserId: viewer.userId } });
    await tx.supportTicket.updateMany({ where: { submittedById: user.id }, data: { submittedById: viewer.userId } });
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
    await tx.user.delete({ where: { id: user.id } });
  });
  return { ok: true as const };
}
