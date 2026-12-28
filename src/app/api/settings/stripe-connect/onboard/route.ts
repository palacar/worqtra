import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { startConnectOnboarding } from "@/server/invoice-payments";
import { appBaseUrl } from "@/server/url";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const result = await startConnectOnboarding(viewer, await appBaseUrl());
    return NextResponse.json(result);
  } catch (error) {
    const known = actionFailure(error, "Stripe onboarding could not be started.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
