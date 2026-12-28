import { MasterOpportunityForm } from "@/components/master-opportunity-form";
import { PageHeader } from "@/components/page-header";
import { eligibleVendors } from "@/server/vendor";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "New work order" };

export default async function NewOpportunityPage() {
  const viewer = await requireViewer();
  const vendors = await eligibleVendors(viewer);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Work orders" title="New work order" description="Send a timed first-to-accept opportunity to approved vendors." />
      <MasterOpportunityForm
        vendors={vendors.map((vendor) => ({
          id: vendor.id,
          name: vendor.name,
          plan: vendor.plan,
          vendorStates: vendor.vendorStates,
          vendorCities: vendor.vendorCities,
          vendorTrades: vendor.vendorTrades,
        }))}
      />
    </div>
  );
}
