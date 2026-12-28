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
  const body = (await request.json().catch(() => null)) as Record<string, string | boolean> | null;
  try {
    const company = await savePaymentMethods(viewer, {
      paypalLink: typeof body?.paypalLink === "string" ? body.paypalLink : "",
      venmoHandle: typeof body?.venmoHandle === "string" ? body.venmoHandle : "",
      cashAppTag: typeof body?.cashAppTag === "string" ? body.cashAppTag : "",
      zelleInfo: typeof body?.zelleInfo === "string" ? body.zelleInfo : "",
      paymentInstructions: typeof body?.paymentInstructions === "string" ? body.paymentInstructions : "",
      acceptCash: body?.acceptCash !== false,
      acceptCheck: body?.acceptCheck !== false,
      checkPayableTo: typeof body?.checkPayableTo === "string" ? body.checkPayableTo : "",
    });
    return NextResponse.json({ ok: true, company });
  } catch (error) {
    const known = actionFailure(error, "Payment methods could not be saved.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
