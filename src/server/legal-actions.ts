"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { recordLegalAcceptance } from "@/server/legal";
import { requireViewer } from "@/server/viewer";

export async function acceptLegalAction() {
  const viewer = await requireViewer();
  if (viewer.role !== "ADMIN" || !viewer.companyId) redirect("/dashboard");
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  await recordLegalAcceptance({ userId: viewer.userId, companyId: viewer.companyId, ip });
  redirect("/dashboard");
}
