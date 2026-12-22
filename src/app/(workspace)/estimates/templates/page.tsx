import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/format";
import { listQuoteTemplates } from "@/server/quote-templates";
import { requireViewer } from "@/server/viewer";
import { decimalToNumber } from "@/server/scope";

export const metadata = { title: "Quote templates" };

export default async function QuoteTemplatesPage() {
  const viewer = await requireViewer();
  const templates = await listQuoteTemplates(viewer);
  return (
    <div>
      <PageHeader
        eyebrow="Quotes"
        title="Templates"
        description="Reusable quote templates for this company. Import one onto a new or existing quote without changing the client."
        actions={
          <Button asChild>
            <Link href="/estimates/templates/new">New template</Link>
          </Button>
        }
      />
      <div className="overflow-hidden rounded-2xl border border-line bg-paper">
        {templates.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-stone-500">No templates yet. Save a quote as a template or create one here.</p>
        ) : (
          <ul>
            {templates.map((template) => {
              const total = template.items.reduce(
                (sum, item) => sum + Math.round(decimalToNumber(item.quantity) * item.unitPriceCents),
                0,
              );
              return (
                <li key={template.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-4 first:border-t-0">
                  <div>
                    <Link href={`/estimates/templates/${template.id}`} className="font-medium text-copper">
                      {template.name}
                    </Link>
                    <p className="text-sm text-stone-500">
                      {template.title} · {template.items.length} line{template.items.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <p className="text-sm tabular-nums">{money(total)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
