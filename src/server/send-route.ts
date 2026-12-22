import { NextResponse } from "next/server";
import { AuthError } from "@/lib/guards";
import { asActionError } from "@/server/errors";
import { sendInvoiceEmail, sendQuoteEmail, type SendDocumentInput } from "@/server/send-document";
import { appBaseUrl } from "@/server/url";
import { getViewer } from "@/server/viewer";

function refuseCrossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}

async function readSendForm(request: Request): Promise<SendDocumentInput> {
  const form = await request.formData();
  const files = [];
  for (const value of form.getAll("files")) {
    if (!(value instanceof File) || value.size === 0) continue;
    files.push({
      filename: value.name,
      content: Buffer.from(await value.arrayBuffer()),
      contentType: value.type || "application/octet-stream",
    });
  }
  return {
    to: String(form.get("to") ?? ""),
    subject: String(form.get("subject") ?? ""),
    message: String(form.get("message") ?? ""),
    sendCopy: String(form.get("sendCopy") ?? "") === "true",
    attachPdf: String(form.get("attachPdf") ?? "true") !== "false",
    files,
    baseUrl: await appBaseUrl(),
  };
}

export async function handleSendRoute(request: Request, kind: "estimate" | "invoice", id: string) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const input = await readSendForm(request);
    const result = kind === "estimate" ? await sendQuoteEmail(viewer, id, input) : await sendInvoiceEmail(viewer, id, input);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const known = asActionError(error);
    if (known) return NextResponse.json(known, { status: 400 });
    if (error instanceof AuthError) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    throw error;
  }
}
