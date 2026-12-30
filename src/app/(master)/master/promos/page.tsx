import { PageHeader } from "@/components/page-header";
import { PromoCodeActions, PromoCodeForm } from "@/components/promo-admin";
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
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Usage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {codes.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-stone-500" colSpan={5}>
                    No promo codes yet.
                  </td>
                </tr>
              ) : (
                codes.map((code) => (
                  <tr key={code.id} className="border-t border-line align-top">
                    <td className="px-4 py-3 font-medium">{code.code}</td>
                    <td className="px-4 py-3">{code.description}</td>
                    <td className="px-4 py-3">
                      {code.usage}
                      {code.maxRedemptions ? ` / ${code.maxRedemptions}` : ""}
                      <p className="text-xs text-stone-500">{code.activeRedemptions} active</p>
                    </td>
                    <td className="px-4 py-3">
                      {code.revokedAt ? "Revoked" : code.active ? "Active" : "Expired"}
                      {code.expiresAt ? <p className="text-xs text-stone-500">Expires {formatWhen(code.expiresAt)}</p> : null}
                    </td>
                    <td className="px-4 py-3">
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
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <aside className="rounded-2xl border border-line bg-paper p-5">
        <h2 className="mb-3 font-serif text-2xl">New promo code</h2>
        <PromoCodeForm />
      </aside>
    </div>
  );
}
