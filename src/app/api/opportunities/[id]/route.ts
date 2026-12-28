import { NextResponse } from "next/server";
import { asActionError } from "@/server/errors";
import { getCompanyOpportunity } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requireViewer();
    const opportunity = await getCompanyOpportunity(viewer, (await context.params).id);
    return NextResponse.json(opportunity);
  } catch (error) {
    const known = asActionError(error);
    return NextResponse.json({ error: known?.error ?? "That work order was not found." }, { status: known ? 400 : 500 });
  }
}
