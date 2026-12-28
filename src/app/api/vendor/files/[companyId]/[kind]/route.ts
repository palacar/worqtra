import fs from "fs";
import { mimeForKey, resolveUpload } from "@/lib/storage";
import { vendorDocumentForViewer } from "@/server/vendor";
import { getViewer } from "@/server/viewer";
import { AuthError } from "@/lib/guards";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ companyId: string; kind: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Unauthorized", { status: 401 });
  const { companyId, kind } = await context.params;
  if (kind !== "w9" && kind !== "coi") return new Response("Not found", { status: 404 });
  try {
    const file = await vendorDocumentForViewer(viewer, companyId, kind);
    const full = resolveUpload(file.path);
    if (!full) return new Response("Not found", { status: 404 });
    const body = await fs.promises.readFile(full);
    return new Response(body, {
      headers: {
        "Content-Type": mimeForKey(file.path),
        "Content-Disposition": `inline; filename="${file.name.replaceAll('"', "")}"`,
      },
    });
  } catch (error) {
    if (error instanceof AuthError && (viewer.role === "TECHNICIAN" || viewer.role === "MASTER")) return new Response("Forbidden", { status: 403 });
    return new Response("Not found", { status: 404 });
  }
}
