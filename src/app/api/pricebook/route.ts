import { NextResponse } from "next/server";
import { importPricebookCsv, savePricebookItem } from "@/server/pricebook";
import { requireViewer } from "@/server/viewer";
import { asActionError } from "@/server/errors";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  try {
    const body = await request.json();
    const item = await savePricebookItem(viewer, body);
    return NextResponse.json({ ok: true, item: { ...item, markupPercent: Number(item.markupPercent) } });
  } catch (error) {
    return NextResponse.json(asActionError(error) ?? { ok: false, error: "The pricing guide item could not be saved." }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  try {
    const body = (await request.json()) as { csv?: string };
    const count = await importPricebookCsv(viewer, body.csv ?? "");
    return NextResponse.json({ ok: true, count });
  } catch (error) {
    return NextResponse.json(asActionError(error) ?? { ok: false, error: "The CSV could not be imported." }, { status: 400 });
  }
}
