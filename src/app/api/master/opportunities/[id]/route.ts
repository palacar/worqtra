import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { getMasterOpportunity } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requireViewer();
    const opportunity = await getMasterOpportunity(viewer, (await context.params).id);
    return NextResponse.json(opportunity);
  } catch (error) {
    const known = actionFailure(error, "That work order was not found.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
