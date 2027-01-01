import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessRole, assertCompany } from "@/lib/guards";
import { requireViewer } from "@/server/viewer";

function clean(value: unknown) {
  return String(value ?? "")
    .trim()
    .replace(/[^A-Za-z0-9-]/g, "")
    .slice(0, 12);
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  if (accessRole(viewer) !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const companyId = assertCompany(viewer);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  await prisma.company.update({
    where: { id: companyId },
    data: {
      estimatePrefix: clean(body?.estimatePrefix),
      invoicePrefix: clean(body?.invoicePrefix),
      jobPrefix: clean(body?.jobPrefix),
    },
  });
  return NextResponse.json({ ok: true });
}
