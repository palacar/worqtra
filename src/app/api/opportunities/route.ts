import { NextResponse } from "next/server";
import { asActionError } from "@/server/errors";
import { listCompanyOpportunities } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";

export async function GET() {
  try {
    const viewer = await requireViewer();
    const payload = await listCompanyOpportunities(viewer);
    return NextResponse.json(payload);
  } catch (error) {
    const known = asActionError(error);
    return NextResponse.json({ error: known?.error ?? "Work orders could not be loaded." }, { status: known ? 400 : 500 });
  }
}
