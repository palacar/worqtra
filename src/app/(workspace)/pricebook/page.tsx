import { PricebookManager } from "@/components/pricebook-manager";
import { PageHeader } from "@/components/page-header";
import { listPresets, listPricebook } from "@/server/pricebook";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Pricebook" };

export default async function PricebookPage() {
  const viewer = await requireViewer();
  const [items, presets] = await Promise.all([listPricebook(viewer), listPresets(viewer)]);
  return (
    <div>
      <PageHeader eyebrow="Pricing" title="Pricebook" description="Services, materials, and labor for quotes, jobs, and invoices." />
      <PricebookManager
        items={items.map((item) => ({ ...item, markupPercent: Number(item.markupPercent) }))}
        presets={presets.map((preset) => ({
          ...preset,
          items: preset.items.map((item) => ({ ...item, quantity: Number(item.quantity) })),
        }))}
      />
    </div>
  );
}
