import { AuthError } from "@/lib/guards";
import { buildPhotoZip } from "@/server/field";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Unauthorized", { status: 401 });
  try {
    const url = new URL(request.url);
    const jobId = url.searchParams.get("jobId");
    const requestId = url.searchParams.get("requestId");
    const zip = await buildPhotoZip(viewer, { jobId, requestId });
    return new Response(Buffer.from(zip.bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${zip.filename}"`,
      },
    });
  } catch (error) {
    const status = error instanceof AuthError ? 403 : 500;
    return new Response(error instanceof AuthError ? error.message : "Could not build the zip.", { status });
  }
}
