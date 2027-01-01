import { LEGAL_EFFECTIVE_DATE, LEGAL_ENTITY_NAME } from "@/lib/legal";
import type { LegalDoc } from "@/lib/legal-docs";

export function LegalDocument({ doc }: { doc: LegalDoc }) {
  return (
    <article className="mx-auto max-w-3xl px-6 py-12">
      <p className="text-xs uppercase tracking-[0.16em] text-copper">{LEGAL_ENTITY_NAME}</p>
      <h1 className="mt-2 font-serif text-4xl">{doc.title}</h1>
      <p className="mt-2 text-sm text-stone-600">
        Version {doc.version} · Effective {LEGAL_EFFECTIVE_DATE}
      </p>
      <div className="mt-8 space-y-6">
        {doc.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-serif text-2xl">{section.heading}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="mt-2 text-sm leading-6 text-stone-700">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
