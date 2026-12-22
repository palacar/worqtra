import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { QuoteTemplateForm } from "@/components/quote-template-form";
import { getQuoteTemplate, serializeQuoteTemplate } from "@/server/quote-templates";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Edit quote template" };

export default async function EditQuoteTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const template = await getQuoteTemplate(viewer, (await params).id);
  if (!template) notFound();
  return (
    <div>
      <PageHeader eyebrow="Quotes" title={template.name} description="Edit this reusable quote template." />
      <QuoteTemplateForm initial={serializeQuoteTemplate(template)} />
    </div>
  );
}
