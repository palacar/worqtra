import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { createMasterUser, listMasterUsers } from "@/server/master-team";
import type { MasterPermissions } from "@/lib/master-permissions";
import { requireViewer } from "@/server/viewer";

export async function GET() {
  try {
    const viewer = await requireViewer();
    const users = await listMasterUsers(viewer);
    return NextResponse.json({ users });
  } catch (error) {
    const known = actionFailure(error, "Master team could not be loaded.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { name?: string; email?: string; masterPermissions?: Partial<MasterPermissions> } | null;
  try {
    const viewer = await requireViewer();
    const created = await createMasterUser(viewer, {
      name: String(body?.name ?? ""),
      email: String(body?.email ?? ""),
      masterPermissions: body?.masterPermissions,
    });
    return NextResponse.json({ ok: true, user: created.user, inviteSent: created.inviteSent });
  } catch (error) {
    const known = actionFailure(error, "The Master Admin could not be added.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
