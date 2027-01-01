import type { Lang } from "@/lib/i18n";

export const FIELD_OUTCOME_LABEL: Record<string, { en: string; es: string }> = {
  COMPLETED: { en: "Completed", es: "Completado" },
  RETURN_TRIP_NEEDED: { en: "Return trip needed", es: "Se necesita otra visita" },
  QUOTE_NEEDED: { en: "Quote needed", es: "Se necesita cotización" },
};

export function fieldOutcomeLabel(outcome: string | null | undefined, lang: Lang = "en") {
  if (!outcome) return "";
  const row = FIELD_OUTCOME_LABEL[outcome];
  if (!row) return outcome;
  return lang === "es" ? row.es : row.en;
}
