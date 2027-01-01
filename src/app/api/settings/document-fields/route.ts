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
  const appliesTo = body?.appliesTo === "INVOICE" ? "INVOICE" : body?.appliesTo === "JOB" ? "JOB" : "ESTIMATE";
  if (!label) return NextResponse.json({ error: "Add a field name." }, { status: 400 });
  const field = await prisma.documentFieldDef.create({ data: { companyId, appliesTo, label, documentId: null } });
  return NextResponse.json({ ok: true, id: field.id });
}

export async function DELETE(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  if (accessRole(viewer) !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const companyId = assertCompany(viewer);
  const id = new URL(request.url).searchParams.get("id") || "";
  const field = await prisma.documentFieldDef.findFirst({ where: { id, companyId, documentId: null } });
  if (!field) return NextResponse.json({ error: "That field is not in your company." }, { status: 404 });
  await prisma.documentFieldDef.delete({ where: { id: field.id } });
  return NextResponse.json({ ok: true });
}
