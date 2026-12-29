import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { clearPayoutAccount, savePayoutAccount } from "@/server/payout-accounts";
import { requireViewer } from "@/server/viewer";

function refuseCrossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as Record<string, string> | null;
  try {
    const account = await savePayoutAccount(viewer, {
      accountHolder: body?.accountHolder,
      bankName: body?.bankName,
      accountType: body?.accountType,
      routingNumber: body?.routingNumber,
      accountNumber: body?.accountNumber,
    });
    return NextResponse.json({ ok: true, account });
  } catch (error) {
    const known = actionFailure(error, "The payout account could not be saved.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}

export async function DELETE(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const account = await clearPayoutAccount(viewer);
    return NextResponse.json({ ok: true, account });
  } catch (error) {
    const known = actionFailure(error, "The payout account could not be cleared.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
