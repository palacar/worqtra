import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { saveUpload } from "@/lib/storage";
import { requireViewer } from "@/server/viewer";
import { asActionError } from "@/server/errors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await requireViewer();
  const url = new URL(request.url);
  const documentType = url.searchParams.get("documentType") ?? "";
  const documentId = url.searchParams.get("documentId") ?? "";
  const attachments = await prisma.documentAttachment.findMany({
    where: { companyId: viewer.companyId ?? "", documentType, documentId },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ attachments });
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  try {
    if (!viewer.companyId || viewer.role === "TECHNICIAN") throw new Error("Attachments can be added by the office.");
    const form = await request.formData();
    const documentType = String(form.get("documentType") ?? "");
    const documentId = String(form.get("documentId") ?? "");
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("Choose a file.");
    const storageKey = await saveUpload(viewer.companyId, file, {
      prefix: "attach",
      maxBytes: 8 * 1024 * 1024,
      allowed: ["image/png", "image/jpeg", "image/webp", "application/pdf"],
    });
    const attachment = await prisma.documentAttachment.create({
      data: {
        companyId: viewer.companyId,
        documentType,
        documentId,
        storageKey,
        originalName: file.name || "attachment",
        mimeType: file.type,
      },
    });
    return NextResponse.json({ ok: true, attachment });
  } catch (error) {
    return NextResponse.json(asActionError(error) ?? { ok: false, error: error instanceof Error ? error.message : "The attachment could not be saved." }, { status: 400 });
  }
}
