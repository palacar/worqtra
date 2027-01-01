export function priceFromCost(unitCostCents: number, markupPercent: number) {
  return Math.round(unitCostCents * (1 + markupPercent / 100));
}
