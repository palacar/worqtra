import { validatePromoCode } from "@/server/promos";
import { asActionError } from "@/server/errors";
import type { PlanId } from "@/lib/plans";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const plan = (url.searchParams.get("plan") ?? "STARTER") as PlanId;
  if (!["STARTER", "GROWTH", "BUSINESS"].includes(plan)) {
    return Response.json({ ok: false, error: "Choose a valid plan." }, { status: 400 });
  }
  try {
    const promo = await validatePromoCode(code, plan);
    return Response.json({ ok: true, ...promo });
  } catch (error) {
    const known = asActionError(error);
    return Response.json({ ok: false, error: known?.error ?? "That promo code is not valid." }, { status: 400 });
  }
}
