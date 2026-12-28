import { prisma } from "@/lib/db";

export async function ensureMasterOwner(emailInput = process.env.MASTER_ADMIN_EMAIL ?? "") {
  const email = emailInput.trim().toLowerCase();
  const named = email ? await prisma.user.findFirst({ where: { email, role: "MASTER" } }) : null;
  const current = named
    ? null
    : await prisma.user.findFirst({ where: { role: "MASTER", isMasterOwner: true }, orderBy: { createdAt: "asc" } });
  const owner =
    named ??
    current ??
    (await prisma.user.findFirst({
      where: { role: "MASTER" },
      orderBy: { createdAt: "asc" },
    }));
  if (!owner) return null;
  await prisma.$transaction([
    prisma.user.updateMany({
      where: { role: "MASTER", isMasterOwner: true, NOT: { id: owner.id } },
      data: { isMasterOwner: false },
    }),
    prisma.user.update({
      where: { id: owner.id },
      data: { isMasterOwner: true, active: true },
    }),
  ]);
  return owner;
}
