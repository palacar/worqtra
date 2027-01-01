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
  const body = (await request.json().catch(() => null)) as { appliesTo?: string; label?: string } | null;
  const label = body?.label?.trim() || "";
  const appliesTo = body?.appliesTo === "INVOICE" ? "INVOICE" : "ESTIMATE";
  if (!label) return NextResponse.json({ error: "Add a field name." }, { status: 400 });
  const field = await prisma.documentFieldDef.create({ data: { companyId, appliesTo, label } });
  return NextResponse.json({ ok: true, id: field.id });
}
