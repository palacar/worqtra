import { NextResponse } from "next/server";
import { asActionError } from "@/server/errors";
import { reviewVendor, updateVendorCoverage } from "@/server/vendor";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    action?: "APPROVE" | "REJECT" | "SUSPEND" | "COVERAGE";
    note?: string;
    trades?: string[];
    states?: string[];
    cities?: string[];
  } | null;
  try {
    const viewer = await requireViewer();
    const id = (await context.params).id;
    if (body?.action === "COVERAGE") {
      await updateVendorCoverage(viewer, id, { trades: body.trades ?? [], states: body.states ?? [], cities: body.cities ?? [] });
    } else if (body?.action === "APPROVE" || body?.action === "REJECT" || body?.action === "SUSPEND") {
      await reviewVendor(viewer, id, { action: body.action, note: body.note, trades: body.trades, states: body.states, cities: body.cities });
    } else {
      return NextResponse.json({ error: "Choose an action." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const known = asActionError(error);
    return NextResponse.json({ error: known?.error ?? "The vendor could not be updated." }, { status: known ? 400 : 500 });
  }
}
