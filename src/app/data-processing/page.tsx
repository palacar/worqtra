import { LegalDocument } from "@/components/legal-document";
import { DPA_DOC } from "@/lib/legal-docs";

export const metadata = { title: "Data Processing Agreement" };

export default function DataProcessingPage() {
  return <LegalDocument doc={DPA_DOC} />;
}
