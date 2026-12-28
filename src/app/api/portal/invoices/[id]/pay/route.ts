import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { createInvoiceConnectCheckout } from "@/server/invoice-payments";
import { appBaseUrl } from "@/server/url";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { token?: string; portalToken?: string } | null;
  try {
    const checkout = await createInvoiceConnectCheckout({
      invoiceId: (await context.params).id,
      token: body?.token,
      portalToken: body?.portalToken,
      baseUrl: await appBaseUrl(),
    });
    return NextResponse.json({ ok: true, url: checkout.url });
  } catch (error) {
    const known = actionFailure(error, "Checkout could not be started.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
