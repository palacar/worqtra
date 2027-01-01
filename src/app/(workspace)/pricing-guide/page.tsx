import { PricebookManager } from "@/components/pricebook-manager";
import { PageHeader } from "@/components/page-header";
import { langOf } from "@/lib/i18n";
import { listPresets, listPricebook } from "@/server/pricebook";
import { requireViewer } from "@/server/viewer";

export async function generateMetadata() {
  const viewer = await requireViewer();
  return { title: langOf(viewer) === "es" ? "Guía de precios" : "Pricing Guide" };
}

export default async function PricingGuidePage() {
  const viewer = await requireViewer();
  const spanish = langOf(viewer) === "es";
  const [items, presets] = await Promise.all([listPricebook(viewer), listPresets(viewer)]);
  return (
    <div>
      <PageHeader
        eyebrow={spanish ? "Precios" : "Pricing"}
        title={spanish ? "Guía de precios" : "Pricing Guide"}
        description={spanish ? "Servicios, materiales y mano de obra para cotizaciones, trabajos y facturas." : "Services, materials, and labor for quotes, jobs, and invoices."}
      />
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
