import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { savePaymentMethods } from "@/server/invoice-payments";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as Record<string, string> | null;
  try {
    const company = await savePaymentMethods(viewer, {
      paypalLink: body?.paypalLink,
      venmoHandle: body?.venmoHandle,
      cashAppTag: body?.cashAppTag,
      zelleInfo: body?.zelleInfo,
      paymentInstructions: body?.paymentInstructions,
    });
    return NextResponse.json({ ok: true, company });
  } catch (error) {
    const known = actionFailure(error, "Payment methods could not be saved.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
