import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessRole, assertCompany } from "@/lib/guards";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const role = accessRole(viewer);
  if (role !== "ADMIN" && role !== "MANAGER") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const companyId = assertCompany(viewer);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const offsets = Array.isArray(body?.reminderOffsets)
    ? body.reminderOffsets.map(Number).filter((value) => [1, 6, 12, 24].includes(value))
    : [24];
  await prisma.company.update({
    where: { id: companyId },
    data: {
      reminderOffsets: offsets,
      autoEmailScheduled: Boolean(body?.autoEmailScheduled),
      autoEmailRescheduled: Boolean(body?.autoEmailRescheduled),
      autoEmailCanceled: Boolean(body?.autoEmailCanceled),
      clientReminderHours: typeof body?.clientReminderHours === "number" ? body.clientReminderHours : null,
    },
  });
  return NextResponse.json({ ok: true });
}
