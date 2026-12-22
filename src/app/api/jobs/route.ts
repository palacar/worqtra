import { AuthError } from "@/lib/guards";
import { createJob } from "@/server/jobs";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (viewer.role === "TECHNICIAN") return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = (await request.json()) as { clientId?: string; title?: string; propertyId?: string | null };
    const job = await createJob(viewer, { clientId: body.clientId ?? "", title: body.title ?? "", propertyId: body.propertyId });
    return Response.json({ id: job.id });
  } catch (error) {
    const status = error instanceof AuthError ? 403 : 400;
    return Response.json({ error: error instanceof AuthError ? error.message : "Could not create that job." }, { status });
  }
}
