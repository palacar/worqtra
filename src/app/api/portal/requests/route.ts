import { NextResponse } from "next/server";
import { AuthError } from "@/lib/guards";
import { attachPortalRequestPhotos, submitPortalRequest } from "@/server/portal";
import { asActionError } from "@/server/errors";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const form = await request.formData();
    const created = await submitPortalRequest(String(form.get("token") ?? ""), {
      description: String(form.get("description") ?? ""),
      propertyId: String(form.get("propertyId") ?? "") || null,
      preferredDate: String(form.get("preferredDate") ?? "") || null,
      alternateDate: String(form.get("alternateDate") ?? "") || null,
      preferredTimeWindow: String(form.get("preferredTimeWindow") ?? "") || null,
      contactName: String(form.get("contactName") ?? ""),
      contactPhone: String(form.get("contactPhone") ?? ""),
      contactEmail: String(form.get("contactEmail") ?? ""),
      newProperty: String(form.get("line1") ?? "").trim()
        ? {
            line1: String(form.get("line1") ?? ""),
            unit: String(form.get("unit") ?? ""),
            city: String(form.get("city") ?? ""),
            state: String(form.get("state") ?? ""),
            postalCode: String(form.get("postalCode") ?? ""),
          }
        : null,
    });
    const photos = form.getAll("photos").filter((value): value is File => value instanceof File && value.size > 0);
    await attachPortalRequestPhotos(String(form.get("token") ?? ""), created.id, photos);
    return NextResponse.json({ ok: true, id: created.id });
  } catch (error) {
    const known = asActionError(error);
    if (known) return NextResponse.json(known, { status: 400 });
    if (error instanceof AuthError) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    throw error;
  }
}
