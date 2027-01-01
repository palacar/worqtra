import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseDayList } from "@/lib/client-identity";
import { accessRole, assertCompany } from "@/lib/guards";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  if (accessRole(viewer) !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const companyId = assertCompany(viewer);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const company = await prisma.company.update({
    where: { id: companyId },
    data: {
      quoteFollowUpEnabled: body?.quoteFollowUpEnabled === true,
      invoiceFollowUpEnabled: body?.invoiceFollowUpEnabled === true,
      visitReminderEnabled: body?.visitReminderEnabled !== false,
      jobClosureFollowUpEnabled: body?.jobClosureFollowUpEnabled === true,
      quoteFollowUpDays: parseDayList(body?.quoteFollowUpDays, [3, 7, 14]),
      invoiceFollowUpDays: parseDayList(body?.invoiceFollowUpDays, [3, 7, 14]),
    },
  });
  return NextResponse.json({ ok: true, companyId: company.id });
}
