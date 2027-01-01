import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessRole, assertCompany } from "@/lib/guards";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  const role = accessRole(viewer);
  if (role !== "ADMIN" && role !== "MANAGER") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const companyId = assertCompany(viewer);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  await prisma.company.update({
    where: { id: companyId },
    data: {
      portalQuotesVisible: body?.portalQuotesVisible !== false,
      portalInvoicesVisible: body?.portalInvoicesVisible !== false,
      requireClientSignatures: body?.requireClientSignatures !== false,
      clientsCanRequestChanges: body?.clientsCanRequestChanges !== false,
    },
  });
  return NextResponse.json({ ok: true });
}
