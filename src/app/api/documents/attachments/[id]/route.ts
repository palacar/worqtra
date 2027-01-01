import fs from "fs";
import { prisma } from "@/lib/db";
import { mimeForKey, resolveUpload } from "@/lib/storage";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer?.companyId) return new Response("Not found", { status: 404 });
  const attachment = await prisma.documentAttachment.findFirst({
    where: { id: (await context.params).id, companyId: viewer.companyId },
  });
  if (!attachment) return new Response("Not found", { status: 404 });
  const full = resolveUpload(attachment.storageKey);
  if (!full) return new Response("Not found", { status: 404 });
  const body = await fs.promises.readFile(full);
  return new Response(body, {
    headers: {
      "Content-Type": attachment.mimeType || mimeForKey(attachment.storageKey),
      "Content-Disposition": `attachment; filename="${attachment.originalName.replaceAll('"', "")}"`,
    },
  });
}
