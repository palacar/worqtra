import { NextResponse } from "next/server";
import { asActionError } from "@/server/errors";
import { reassignOpportunity } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";
import type { Plan } from "@prisma/client";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const viewer = await requireViewer();
    await reassignOpportunity(viewer, (await context.params).id, {
      mode: body?.mode === "DIRECT" ? "DIRECT" : "BROADCAST",
      companyId: String(body?.companyId ?? ""),
      acceptWindowMinutes: Number(body?.acceptWindowMinutes ?? 0) || undefined,
      filterState: String(body?.filterState ?? ""),
      filterCity: String(body?.filterCity ?? ""),
      filterPlan: (String(body?.filterPlan ?? "") as Plan | "") || "",
      trades: Array.isArray(body?.trades) ? body.trades.map(String) : [],
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const known = asActionError(error);
    return NextResponse.json({ error: known?.error ?? "The work order could not be reassigned." }, { status: known ? 400 : 500 });
  }
}
