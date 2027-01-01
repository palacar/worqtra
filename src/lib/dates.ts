export const BUSINESS_TZ = "America/Chicago";

export function todayKey(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDateKey(key: string, days: number) {
  const [y, m, d] = key.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function mondayKey(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const delta = dow === 0 ? -6 : 1 - dow;
  return addDateKey(dateKey, delta);
}

export function dateKeyToNoonUtc(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

export function dateKeyFromUtcNoon(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function isPastDue(due: Date, now = new Date()) {
  return dateKeyFromUtcNoon(due) < todayKey(now);
}

export function daysPastDue(due: Date, now = new Date()) {
  const start = Date.parse(`${dateKeyFromUtcNoon(due)}T00:00:00Z`);
  const end = Date.parse(`${todayKey(now)}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

export function monthRange(today = todayKey()) {
  const [y, m] = today.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { from: start, to: addDateKey(nextMonth, -1) };
}

function zoneOffsetMs(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const bag = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  let hour = Number(bag.hour);
  if (hour === 24) hour = 0;
  const asUtc = Date.UTC(
    Number(bag.year),
    Number(bag.month) - 1,
    Number(bag.day),
    hour,
    Number(bag.minute),
    Number(bag.second),
  );
  return asUtc - instant.getTime();
}

/** Interpret a calendar date and HH:mm as America/Chicago wall time. */
export function zonedDateTime(dateKey: string, time: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const utcClock = Date.UTC(y, m - 1, d, hh, mm, 0);
  let instant = new Date(utcClock);
  for (let i = 0; i < 2; i += 1) {
    instant = new Date(utcClock - zoneOffsetMs(instant, BUSINESS_TZ));
  }
  return instant;
}

export function zonedParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TZ,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const bag = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  let hour = Number(bag.hour);
  if (hour === 24) hour = 0;
  return {
    dateKey: `${bag.year}-${bag.month}-${bag.day}`,
    minutes: hour * 60 + Number(bag.minute),
  };
}

export function formatWhen(date: Date, withTime = false, locale = "en-US") {
  return new Intl.DateTimeFormat(locale, {
    timeZone: BUSINESS_TZ,
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(date);
}

export function formatWeekday(dateKey: string, locale = "en-US") {
  const noon = dateKeyToNoonUtc(dateKey);
  return new Intl.DateTimeFormat(locale, {
    timeZone: BUSINESS_TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(noon);
}

export function formatTimeFromMinutes(minutes: number, locale = "en-US") {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const spanish = locale.toLowerCase().startsWith("es");
  const suffix = h24 >= 12 ? (spanish ? "p.m." : "PM") : spanish ? "a.m." : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function dateKeyInRange(key: string, from: string, to: string) {
  return key >= from && key <= to;
}

export function weekRange(today = todayKey()) {
  const from = mondayKey(today);
  return { from, to: addDateKey(from, 6) };
}

export function dateKeyStart(key: string) {
  return zonedDateTime(key, "00:00");
}

export function dateKeyEndExclusive(key: string) {
  return zonedDateTime(addDateKey(key, 1), "00:00");
}

export function todayKeyIn(timeZone: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function zonedDateTimeIn(dateKey: string, time: string, timeZone: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const utcClock = Date.UTC(y, m - 1, d, hh, mm, 0);
  let instant = new Date(utcClock);
  for (let i = 0; i < 2; i += 1) {
    instant = new Date(utcClock - zoneOffsetMs(instant, timeZone));
  }
  return instant;
}

export function sundayKey(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDateKey(dateKey, -dow);
}

export function sunSatRange(today: string) {
  const from = sundayKey(today);
  return { from, to: addDateKey(from, 6) };
}

export function dateKeyInZone(date: Date, timeZone: string) {
  return todayKeyIn(timeZone, date);
}
