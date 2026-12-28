import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { deleteMasterUser, resendMasterInvite, setMasterUserActive, updateMasterPermissions } from "@/server/master-team";
import type { MasterPermissions } from "@/lib/master-permissions";
import { requireViewer } from "@/server/viewer";

function forbidCrossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = forbidCrossSite(request);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as { action?: string; active?: boolean; masterPermissions?: Partial<MasterPermissions> } | null;
  try {
    const viewer = await requireViewer();
    const id = (await context.params).id;
    if (body?.action === "resend") {
      const result = await resendMasterInvite(viewer, id);
      return NextResponse.json({ ok: true, inviteSent: result.inviteSent });
    }
    if (body?.action === "permissions" && body.masterPermissions) {
      const user = await updateMasterPermissions(viewer, id, body.masterPermissions);
      return NextResponse.json({ ok: true, user });
    }
    if (typeof body?.active === "boolean") {
      const user = await setMasterUserActive(viewer, id, body.active);
      return NextResponse.json({ ok: true, user });
    }
    return NextResponse.json({ error: "Choose a Master Team action." }, { status: 400 });
  } catch (error) {
    const known = actionFailure(error, "The Master Admin could not be updated.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = forbidCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer();
    await deleteMasterUser(viewer, (await context.params).id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const known = actionFailure(error, "The Master Admin could not be removed.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
