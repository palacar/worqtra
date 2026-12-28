import { NextResponse } from "next/server";
import { asActionError } from "@/server/errors";
import { saveVendorProfile, uploadVendorDocument } from "@/server/vendor";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const viewer = await requireViewer();
    const form = await request.formData();
    const kind = String(form.get("kind") ?? "");
    if (kind === "w9" || kind === "coi") {
      const file = form.get("file");
      if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
      await uploadVendorDocument(viewer, kind, file, String(form.get("coiExpiresAt") ?? "") || null);
    } else {
      await saveVendorProfile(viewer, {
        workNetworkOptIn: String(form.get("workNetworkOptIn") ?? "") === "true",
        trades: String(form.get("trades") ?? "")
          .split("|")
          .map((item) => item.trim())
          .filter(Boolean),
        states: String(form.get("states") ?? "")
          .split("|")
          .map((item) => item.trim())
          .filter(Boolean),
        cities: String(form.get("cities") ?? "")
          .split("|")
          .map((item) => item.trim())
          .filter(Boolean),
        coiExpiresAt: String(form.get("coiExpiresAt") ?? "") || null,
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const known = asActionError(error);
    return NextResponse.json({ error: known?.error ?? "The vendor profile could not be saved." }, { status: known ? 400 : 500 });
  }
}
