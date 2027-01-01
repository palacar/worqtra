import { LegalDocument } from "@/components/legal-document";
import { TERMS_DOC } from "@/lib/legal-docs";

export const metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return <LegalDocument doc={TERMS_DOC} />;
}
