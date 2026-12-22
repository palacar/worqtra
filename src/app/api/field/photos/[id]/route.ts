import fs from "fs";
import { AuthError } from "@/lib/guards";
import { loadFieldPhoto, photoDownloadName } from "@/server/field";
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
