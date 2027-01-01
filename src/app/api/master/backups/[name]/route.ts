import fs from "fs";
import { backupFilePath } from "@/server/backups";
import { requireViewer } from "@/server/viewer";

export async function GET(_request: Request, context: { params: Promise<{ name: string }> }) {
  const viewer = await requireViewer();
  if (viewer.role !== "MASTER" || !viewer.isMasterOwner) return new Response("Not found", { status: 404 });
  const name = (await context.params).name;
  const full = backupFilePath(name);
  if (!full || !fs.existsSync(full)) return new Response("Not found", { status: 404 });
  const body = fs.createReadStream(full);
  return new Response(body as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
