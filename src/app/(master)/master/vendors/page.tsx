import { MasterVendorCard } from "@/components/master-vendor-card";
import { PageHeader } from "@/components/page-header";
import { STANDARD_TRADES, US_STATES } from "@/lib/vendor";
import { listVendors } from "@/server/vendor";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Vendors" };

export default async function MasterVendorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireMasterViewer("vendors");
  const params = await searchParams;
  const filters = {
    status: typeof params.status === "string" ? params.status : "ALL",
    state: typeof params.state === "string" ? params.state : "",
    city: typeof params.city === "string" ? params.city : "",
    trade: typeof params.trade === "string" ? params.trade : "",
    plan: typeof params.plan === "string" ? params.plan : "",
    q: typeof params.q === "string" ? params.q : "",
  };
  const vendors = await listVendors(viewer, filters);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Worqtra platform" title="Vendors" description="Review W-9 and insurance documents, then approve companies for the work network." />
      <form className="grid gap-2 rounded-2xl border border-line bg-paper p-4 sm:grid-cols-3 lg:grid-cols-6">
        <select name="status" defaultValue={filters.status} className="h-10 rounded-lg border border-line px-3 text-sm">
          <option value="ALL">All</option>
          <option value="PENDING_REVIEW">Pending review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="INSURANCE_EXPIRED">Insurance expired</option>
        </select>
        <select name="state" defaultValue={filters.state} className="h-10 rounded-lg border border-line px-3 text-sm">
          <option value="">Any state</option>
          {US_STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
        <input name="city" defaultValue={filters.city} placeholder="City" className="h-10 rounded-lg border border-line px-3 text-sm" />
        <select name="trade" defaultValue={filters.trade} className="h-10 rounded-lg border border-line px-3 text-sm">
          <option value="">Any trade</option>
          {STANDARD_TRADES.map((trade) => (
            <option key={trade} value={trade}>
              {trade}
            </option>
          ))}
        </select>
        <select name="plan" defaultValue={filters.plan} className="h-10 rounded-lg border border-line px-3 text-sm">
          <option value="">Any plan</option>
          <option value="STARTER">Starter</option>
          <option value="GROWTH">Growth</option>
          <option value="BUSINESS">Business</option>
        </select>
        <input name="q" defaultValue={filters.q} placeholder="Company name" className="h-10 rounded-lg border border-line px-3 text-sm" />
        <button className="h-10 rounded-lg bg-copper px-4 text-sm text-white sm:col-span-3 lg:col-span-6">Filter vendors</button>
      </form>
      <div className="space-y-4">
        {vendors.length === 0 ? <p className="text-sm text-stone-500">No vendors match those filters.</p> : null}
        {vendors.map((vendor) => (
          <MasterVendorCard
            key={vendor.id}
            vendor={{
              ...vendor,
              coiExpiresAt: vendor.coiExpiresAt ? vendor.coiExpiresAt.toISOString() : null,
            }}
          />
        ))}
      </div>
    </div>
  );
}
