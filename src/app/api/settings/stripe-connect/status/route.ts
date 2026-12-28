import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { disconnectConnect, refreshConnectStatus } from "@/server/invoice-payments";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { action?: string } | null;
  try {
    const company = body?.action === "disconnect" ? await disconnectConnect(viewer) : await refreshConnectStatus(viewer);
    return NextResponse.json({
      ok: true,
      status: company.stripeConnectStatus,
      chargesEnabled: company.stripeConnectChargesEnabled,
      payoutsEnabled: company.stripeConnectPayoutsEnabled,
    });
  } catch (error) {
    const known = actionFailure(error, "Stripe status could not be refreshed.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
