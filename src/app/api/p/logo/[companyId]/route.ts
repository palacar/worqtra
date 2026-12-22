import fs from "fs";
import { prisma } from "@/lib/db";
import { mimeForKey, resolveUpload } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await context.params;
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { logoPath: true, status: true },
  });
  if (!company?.logoPath || company.status !== "ACTIVE") return new Response("Not found", { status: 404 });
  const full = resolveUpload(company.logoPath);
  if (!full) return new Response("Not found", { status: 404 });
  const body = await fs.promises.readFile(full);
  return new Response(body, {
    headers: {
      "Content-Type": mimeForKey(company.logoPath),
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=300",
    },
  });
}
