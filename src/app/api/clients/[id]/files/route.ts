import { NextResponse } from "next/server";
import { AuthError } from "@/lib/guards";
import { saveUpload } from "@/lib/storage";
import { addClientFile } from "@/server/clients";
import { asActionError } from "@/server/errors";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

function refuseCrossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
    }
    const storageKey = await saveUpload(viewer.companyId ?? "", file, {
      prefix: "client",
      maxBytes: 10 * 1024 * 1024,
      allowed: ["image/png", "image/jpeg", "image/webp", "application/pdf"],
    });
    const saved = await addClientFile(viewer, (await context.params).id, {
      originalName: file.name,
      storageKey,
      mimeType: file.type,
    });
    if (!saved) return NextResponse.json({ error: "That client is not in your company." }, { status: 404 });
    return NextResponse.json({ ok: true, id: saved.id });
  } catch (error) {
    const known = asActionError(error);
    if (known) return NextResponse.json(known, { status: 400 });
    if (error instanceof AuthError) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    throw error;
  }
}
