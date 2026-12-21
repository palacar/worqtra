import { money } from "@/lib/format";

export function normalizeQuery(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, 80);
}

export function amountQuery(value: string) {
  const cleaned = value.trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  return cleaned;
}

export function amountMatches(cents: number, query: string) {
  const cleaned = amountQuery(query);
  if (!cleaned) return false;
  const dollars = (cents / 100).toFixed(2);
  const whole = String(Math.trunc(cents / 100));
  if (cleaned.includes(".")) return dollars.startsWith(cleaned) || dollars === Number(cleaned).toFixed(2);
  return whole === cleaned || whole.startsWith(cleaned) || dollars.startsWith(cleaned);
}

export function textMatches(haystack: string, query: string) {
  const needle = normalizeQuery(query).toLowerCase();
  if (!needle) return false;
  return haystack.toLowerCase().includes(needle);
}

export function recordMatches(haystack: string, query: string, cents?: number | null) {
  if (textMatches(haystack, query)) return true;
  if (cents != null && amountMatches(cents, query)) return true;
  const cleaned = query.replace(/[$,\s]/g, "");
  if (cleaned && cleaned !== query.trim() && textMatches(haystack, cleaned)) return true;
  return false;
}

export function moneySearchText(cents: number) {
  return `${money(cents)} ${(cents / 100).toFixed(2)} ${Math.trunc(cents / 100)}`;
}
