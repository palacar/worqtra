import { ForbiddenError, AuthError } from "@/lib/guards";
import { deleteTimeEntry, updateTimeEntry } from "@/server/time";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

function fail(error: unknown) {
  if (error instanceof ForbiddenError) return Response.json({ error: error.message }, { status: 403 });
  if (error instanceof AuthError) {
    const status = error.message.includes("Technicians cannot") || error.message.includes("cannot edit") ? 403 : 404;
    return Response.json({ error: error.message }, { status });
  }
  return Response.json({ error: "Could not update that timesheet." }, { status: 400 });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return Response.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = (await request.json()) as { clockIn?: string; clockOut?: string | null; notes?: string; jobId?: string | null; reason?: string };
    const { id } = await context.params;
    await updateTimeEntry(viewer, id, {
      clockIn: body.clockIn ? new Date(body.clockIn) : undefined,
      clockOut: body.clockOut === undefined ? undefined : body.clockOut ? new Date(body.clockOut) : null,
      notes: body.notes,
      jobId: body.jobId,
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
    await deleteTimeEntry(viewer, (await context.params).id, body?.reason);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
