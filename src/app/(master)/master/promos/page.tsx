import { PageHeader } from "@/components/page-header";
import { PromoCodeActions, PromoCodeForm, PromoShareActions } from "@/components/promo-admin";
import { formatWhen } from "@/lib/dates";
import { listPromoCodes } from "@/server/promos";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Promo codes" };

export default async function PromoCodesPage() {
  const viewer = await requireMasterViewer("promos");
  const codes = await listPromoCodes(viewer);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div>
        <PageHeader
          eyebrow="Worqtra platform"
          title="Promo codes"
          description="Create, review, and revoke access codes. Revoking a code stops future sign-ups. Revoke Discount returns redeemed companies to standard pricing."
        />
        {codes.length === 0 ? (
          <p className="rounded-2xl border border-line bg-paper px-4 py-6 text-sm text-stone-500">No promo codes yet.</p>
        ) : (
          <ul className="space-y-3">
            {codes.map((code) => (
              <li key={code.id} className="rounded-2xl border border-line bg-paper p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{code.code}</p>
                    <p className="mt-1 text-sm text-stone-600">{code.description}</p>
                    <p className="mt-1 text-xs text-stone-500">
                      {code.usage}
                      {code.maxRedemptions ? ` / ${code.maxRedemptions}` : ""} used · {code.activeRedemptions} active ·{" "}
                      {code.revokedAt ? "Revoked" : code.active ? "Active" : "Expired"}
                      {code.expiresAt ? ` · Expires ${formatWhen(code.expiresAt)}` : ""}
                    </p>
                  </div>
                </div>
                <PromoShareActions code={code.code} active={code.active} />
                <div className="mt-3">
                  <PromoCodeActions
                    promo={{
                      id: code.id,
                      code: code.code,
                      discountType: code.discountType,
                      percentOff: code.percentOff,
                      amountOffCents: code.amountOffCents,
                      appliesToPlan: code.appliesToPlan,
                      durationType: code.durationType,
                      durationMonths: code.durationMonths,
                      maxRedemptions: code.maxRedemptions,
                      expiresAt: code.expiresAt,
                    }}
                    revoked={Boolean(code.revokedAt)}
                    editable={code.usage === 0}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <aside className="rounded-2xl border border-line bg-paper p-5">
        <h2 className="mb-3 font-serif text-2xl">New promo code</h2>
        <PromoCodeForm />
      </aside>
    </div>
  );
}
