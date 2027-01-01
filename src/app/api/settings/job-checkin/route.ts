import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessRole, assertCompany } from "@/lib/guards";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  if (accessRole(viewer) !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const companyId = assertCompany(viewer);
  const body = (await request.json().catch(() => null)) as { requireClockInBeforeJobCheckIn?: boolean } | null;
  const company = await prisma.company.update({
    where: { id: companyId },
    data: { requireClockInBeforeJobCheckIn: body?.requireClockInBeforeJobCheckIn === true },
  });
  return NextResponse.json({ ok: true, requireClockInBeforeJobCheckIn: company.requireClockInBeforeJobCheckIn });
}
