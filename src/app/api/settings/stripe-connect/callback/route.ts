import { NextResponse } from "next/server";
import { refreshConnectStatus } from "@/server/invoice-payments";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await refreshConnectStatus(viewer);
  return NextResponse.redirect(new URL("/settings?connect=return", request.url));
}
