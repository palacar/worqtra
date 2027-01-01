const cache = new Map<string, { lat: number; lng: number } | null>();

export async function geocodeAddress(address: string) {
  const key = address.trim().toLowerCase();
  if (!key) return null;
  if (cache.has(key)) return cache.get(key) ?? null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
    const response = await fetch(url, {
      headers: { "User-Agent": "WorqtraTimesheets/1.0 (https://app.worqtra.com)" },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) {
      cache.set(key, null);
      return null;
    }
    const rows = (await response.json()) as { lat?: string; lon?: string }[];
    const lat = Number(rows[0]?.lat);
    const lng = Number(rows[0]?.lon);
    const point = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    cache.set(key, point);
    return point;
  } catch {
    cache.set(key, null);
    return null;
  }
}
