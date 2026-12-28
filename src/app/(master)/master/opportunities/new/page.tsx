import { MasterOpportunityForm } from "@/components/master-opportunity-form";
import { PageHeader } from "@/components/page-header";
import { listSelectableCompanies } from "@/server/vendor";
import { hasMasterAbility } from "@/lib/guards";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "New work order" };

export default async function NewOpportunityPage() {
  const viewer = await requireMasterViewer("workOrders");
  const vendors = await listSelectableCompanies(viewer);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Work orders" title="New work order" description="Send a timed first-to-accept opportunity to approved vendors." />
      <MasterOpportunityForm
        canSeeClientPricing={hasMasterAbility(viewer, "clientPricing")}
        vendors={vendors}
      />
    </div>
  );
}
