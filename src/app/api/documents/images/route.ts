import { NextResponse } from "next/server";
import { attachExistingImage, listDocumentImages, saveDocumentImage, sourcePhotos } from "@/server/document-images";
import { requireViewer } from "@/server/viewer";
import { asActionError } from "@/server/errors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await requireViewer();
  const url = new URL(request.url);
  const documentType = url.searchParams.get("documentType") ?? "";
  const documentId = url.searchParams.get("documentId") ?? "";
  if (url.searchParams.get("sources") === "1") {
    const sources = await sourcePhotos(viewer, {
      clientId: url.searchParams.get("clientId"),
      requestId: url.searchParams.get("requestId"),
      jobId: url.searchParams.get("jobId"),
    });
    return NextResponse.json({ sources });
  }
  const images = await listDocumentImages(viewer.companyId ?? "", documentType, documentId);
  return NextResponse.json({ images });
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  try {
    const form = await request.formData();
    const documentType = String(form.get("documentType") ?? "");
    const documentId = String(form.get("documentId") ?? "");
    const lineId = String(form.get("lineId") ?? "") || null;
    const existing = String(form.get("storageKey") ?? "");
    const image = existing
      ? await attachExistingImage(viewer, { documentType, documentId, lineId, storageKey: existing, caption: String(form.get("caption") ?? "") })
      : await saveDocumentImage(viewer, {
          documentType,
          documentId,
          lineId,
          caption: String(form.get("caption") ?? ""),
          file: form.get("file") as File,
        });
    return NextResponse.json({ ok: true, image });
  } catch (error) {
    return NextResponse.json(asActionError(error) ?? { ok: false, error: "The image could not be saved." }, { status: 400 });
  }
}
