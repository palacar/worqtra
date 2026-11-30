export function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function formatQty(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

export function formatHours(hours: number) {
  return hours.toFixed(2);
}

export function formatPercent(ratio: number | null) {
  if (ratio == null || !Number.isFinite(ratio)) return "—";
  return `${(ratio * 100).toFixed(1)}%`;
}

export function hoursBetween(start: Date, end: Date) {
  return Math.max(0, (end.getTime() - start.getTime()) / 3_600_000);
}

export function laborCents(hours: number, hourlyCostCents: number) {
  return Math.round(hours * hourlyCostCents);
}

export function formatAddress(parts: {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}) {
  const cityLine = [parts.city, parts.state].filter(Boolean).join(", ");
  const cityPostal = [cityLine, parts.postalCode].filter(Boolean).join(" ");
  return [parts.line1, parts.line2, cityPostal].filter(Boolean).join("\n");
}

export function mapsHref(address: string) {
  return `https://maps.google.com/?q=${encodeURIComponent(address.replaceAll("\n", ", "))}`;
}

export function onBrandText(hex: string) {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!match) return "#fffaf5";
  const raw = match[1];
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#1c1915" : "#fffaf5";
}

export function oneParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function csvEscape(value: string | number | null | undefined) {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: Array<Array<string | number | null>>) {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) lines.push(row.map(csvEscape).join(","));
  return lines.join("\n");
}
