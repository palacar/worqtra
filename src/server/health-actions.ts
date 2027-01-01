"use server";

import { prisma } from "@/lib/db";
import { requireMasterViewer } from "@/server/viewer";

export async function resolveErrorAction(id: string) {
  await requireMasterViewer("companies");
  await prisma.errorEvent.update({ where: { id }, data: { resolvedAt: new Date() } });
}
