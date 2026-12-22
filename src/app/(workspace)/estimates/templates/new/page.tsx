import { PageHeader } from "@/components/page-header";
import { QuoteTemplateForm } from "@/components/quote-template-form";

export const metadata = { title: "New quote template" };

export default function NewQuoteTemplatePage() {
  return (
    <div>
      <PageHeader eyebrow="Quotes" title="New template" description="Save the title, description of work, line items, and client notes you reuse." />
      <QuoteTemplateForm />
    </div>
  );
}
