import { NextResponse } from "next/server";
import { savePreset } from "@/server/pricebook";
import { requireViewer } from "@/server/viewer";
import { asActionError } from "@/server/errors";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  try {
    const preset = await savePreset(viewer, await request.json());
    return NextResponse.json({
      ok: true,
      preset: {
        ...preset,
        items: preset.items.map((item) => ({ ...item, quantity: Number(item.quantity) })),
      },
    });
  } catch (error) {
    return NextResponse.json(asActionError(error) ?? { ok: false, error: "The preset could not be saved." }, { status: 400 });
  }
}
