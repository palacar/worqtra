import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  const viewer = await requireViewer();
  const url = new URL(request.url);
  const number = url.searchParams.get("number") || "";
  const id = url.searchParams.get("id") || "";
  if (!viewer.companyId || !number) return NextResponse.json({ duplicate: false });
  const clash = await prisma.estimate.findFirst({
    where: { companyId: viewer.companyId, number, ...(id ? { id: { not: id } } : {}) },
    select: { id: true },
  });
  return NextResponse.json({ duplicate: Boolean(clash) });
}
