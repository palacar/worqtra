export function platformFeeCents(amountCents: number, feeBps: number, flatCents: number) {
  if (!Number.isFinite(amountCents) || amountCents <= 0) return 0;
  const bps = Math.max(0, Math.min(1000, Math.round(feeBps)));
  const flat = Math.max(0, Math.round(flatCents));
  const fee = Math.round((amountCents * bps) / 10000) + flat;
  return Math.max(0, Math.min(fee, Math.max(0, amountCents - 1)));
}

export function feePreview(amountCents: number, feeBps: number, flatCents: number) {
  return platformFeeCents(amountCents, feeBps, flatCents);
}
