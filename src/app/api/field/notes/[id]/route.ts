import { AuthError } from "@/lib/guards";
import { deleteFieldNote, updateFieldNote } from "@/server/field";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (viewer.role === "TECHNICIAN") return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = (await request.json()) as { body?: string };
    await updateFieldNote(viewer, (await context.params).id, body.body ?? "");
    return Response.json({ ok: true });
  } catch (error) {
    const status = error instanceof AuthError ? 403 : 400;
    return Response.json({ error: error instanceof AuthError ? error.message : "Could not edit that note." }, { status });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (viewer.role === "TECHNICIAN") return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    await deleteFieldNote(viewer, (await context.params).id);
    return Response.json({ ok: true });
  } catch (error) {
    const status = error instanceof AuthError ? 403 : 400;
    return Response.json({ error: error instanceof AuthError ? error.message : "Could not delete that note." }, { status });
  }
}
