import fs from "fs";
import { AuthError } from "@/lib/guards";
import { deleteFieldPhoto, loadFieldPhoto, photoDownloadName } from "@/server/field";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Unauthorized", { status: 401 });
  try {
    const { id } = await context.params;
    const { photo, full, mime } = await loadFieldPhoto(viewer, id);
    const download = new URL(request.url).searchParams.get("download") === "1";
    const body = await fs.promises.readFile(full);
    const filename = photoDownloadName(photo, 1);
    return new Response(body, {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      },
    });
  } catch (error) {
    const status = error instanceof AuthError ? 404 : 500;
    return new Response("Not found", { status });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (viewer.role === "TECHNICIAN") return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    await deleteFieldPhoto(viewer, (await context.params).id);
    return Response.json({ ok: true });
  } catch (error) {
    const status = error instanceof AuthError ? 403 : 400;
    return Response.json({ error: error instanceof AuthError ? error.message : "Could not delete that photo." }, { status });
  }
}
