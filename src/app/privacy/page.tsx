import { LegalDocument } from "@/components/legal-document";
import { PRIVACY_DOC } from "@/lib/legal-docs";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return <LegalDocument doc={PRIVACY_DOC} />;
}
