import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normalizePaymentTerms } from "@/lib/payment-terms";
import { accessRole, assertCompany } from "@/lib/guards";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  if (accessRole(viewer) !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const companyId = assertCompany(viewer);
  const body = (await request.json().catch(() => null)) as { defaultPaymentTerms?: string } | null;
  const company = await prisma.company.update({
    where: { id: companyId },
    data: { defaultPaymentTerms: normalizePaymentTerms(body?.defaultPaymentTerms) },
  });
  return NextResponse.json({ ok: true, defaultPaymentTerms: company.defaultPaymentTerms });
}
