import { prisma } from "@/lib/db";
import { mimeForKey, resolveUpload } from "@/lib/storage";
import { getViewer } from "@/server/viewer";
import fs from "fs";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ companyId: string; file: string }> }) {
  const { companyId, file } = await context.params;
  const key = `${companyId}/${file}`;
  const viewer = await getViewer();
  if (!viewer || viewer.companyId !== companyId) return new Response("Not found", { status: 404 });
  const [expense, company, clientFile] = await Promise.all([
    prisma.expense.findFirst({ where: { receiptPath: key, companyId } }),
    prisma.company.findFirst({ where: { id: companyId, logoPath: key } }),
    prisma.clientFile.findFirst({ where: { storageKey: key, companyId } }),
  ]);
  if (!expense && !company && !clientFile) return new Response("Not found", { status: 404 });
  if ((expense || clientFile) && viewer.role === "TECHNICIAN") {
    return new Response("Forbidden", { status: 403 });
  }
  const full = resolveUpload(key);
  if (!full) return new Response("Not found", { status: 404 });
  const body = await fs.promises.readFile(full);
  return new Response(body, {
    headers: {
      "Content-Type": mimeForKey(key),
      "Content-Disposition": "inline",
    },
  });
}
