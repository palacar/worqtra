import { prisma } from "@/lib/db";

export async function recordSecurityEvent(input: {
  kind: string;
  email?: string;
  userId?: string | null;
  companyId?: string | null;
  ip?: string;
  detail?: string;
}) {
  await prisma.securityEvent.create({
    data: {
      kind: input.kind,
      email: input.email ?? "",
      userId: input.userId ?? null,
      companyId: input.companyId ?? null,
      ip: input.ip ?? "",
      detail: input.detail ?? "",
    },
  });
}
