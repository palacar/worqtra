export type QuoteTemplateLine = {
  name: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  taxable: boolean;
};

export function templateLineDescription(name: string, description: string) {
  const task = name.trim();
  const detail = description.trim();
  if (task && detail) return `${task} — ${detail}`;
  return task || detail;
}

export function templateLinesToEstimateLines(items: QuoteTemplateLine[]) {
  return items.map((item) => ({
    description: item.name.trim() || item.description.trim() || "Line",
    details: item.description.trim() || null,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    taxable: item.taxable,
  }));
}
