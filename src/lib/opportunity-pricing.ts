export function omitClientPrice<T extends object>(row: T): Omit<T, "clientPriceCents"> {
  const copy = { ...row } as T & { clientPriceCents?: number | null };
  delete copy.clientPriceCents;
  return copy;
}

export function netMarginCents(clientPriceCents?: number | null, vendorContractCents?: number | null) {
  if (clientPriceCents == null || vendorContractCents == null) return null;
  return clientPriceCents - vendorContractCents;
}

export function marginPercent(clientPriceCents: number, vendorContractCents: number) {
  if (clientPriceCents <= 0) return null;
  return (clientPriceCents - vendorContractCents) / clientPriceCents;
}

export function dollarsToCents(value: unknown) {
  if (value == null || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100);
}
