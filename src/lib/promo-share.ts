export const PROMO_SHARE_ORIGIN = "https://worqtra.com";

export function promoShareUrl(code: string) {
  return `${PROMO_SHARE_ORIGIN}/signup?promo=${encodeURIComponent(code.trim().toUpperCase())}`;
}

export function promoShareActive(input: { revokedAt?: Date | string | null; expiresAt?: Date | string | null; active?: boolean }) {
  if (input.revokedAt) return false;
  if (input.active === false) return false;
  if (input.expiresAt && new Date(input.expiresAt).getTime() <= Date.now()) return false;
  return true;
}
