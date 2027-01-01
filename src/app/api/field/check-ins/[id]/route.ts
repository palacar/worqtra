import { ForbiddenError, AuthError } from "@/lib/guards";
import { deleteFieldCheckIn, updateFieldCheckIn } from "@/server/field";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

function fail(error: unknown) {
  if (error instanceof ForbiddenError) return Response.json({ error: error.message }, { status: 403 });
  if (error instanceof AuthError) {
    const status = error.message.includes("cannot edit") ? 403 : 404;
    return Response.json({ error: error.message }, { status });
  }
  return Response.json({ error: "Could not update that check-in." }, { status: 400 });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return Response.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = (await request.json()) as {
      checkInAt?: string;
      checkOutAt?: string | null;
      checkInNote?: string;
      checkOutNote?: string;
      outcome?: string | null;
      reason?: string;
    };
    await updateFieldCheckIn(viewer, (await context.params).id, {
      checkInAt: body.checkInAt ? new Date(body.checkInAt) : undefined,
      checkOutAt: body.checkOutAt === undefined ? undefined : body.checkOutAt ? new Date(body.checkOutAt) : null,
      checkInNote: body.checkInNote,
      checkOutNote: body.checkOutNote,
      outcome: body.outcome,
      reason: body.reason,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return Response.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = (await request.json().catch(() => null)) as { reason?: string } | null;
    await deleteFieldCheckIn(viewer, (await context.params).id, body?.reason);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
