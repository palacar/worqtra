import { addDateKey, dateKeyInZone, sundayKey } from "@/lib/dates";
import { hoursBetween } from "@/lib/format";

export type HoursEntry = {
  userId: string;
  userName: string;
  clockIn: Date;
  clockOut: Date | null;
};

export function entryHours(entry: { clockIn: Date; clockOut: Date | null }) {
  return entry.clockOut ? hoursBetween(entry.clockIn, entry.clockOut) : 0;
}

export function summarizePeople(entries: HoursEntry[], timeZone: string) {
  const byPerson = new Map<string, { userId: string; name: string; hours: number; regular: number; overtime: number }>();
  const weekHours = new Map<string, number>();
  for (const entry of entries) {
    const hours = entryHours(entry);
    const person = byPerson.get(entry.userId) ?? { userId: entry.userId, name: entry.userName, hours: 0, regular: 0, overtime: 0 };
    person.hours += hours;
    byPerson.set(entry.userId, person);
    const week = sundayKey(dateKeyInZone(entry.clockIn, timeZone));
    const key = `${entry.userId}:${week}`;
    weekHours.set(key, (weekHours.get(key) ?? 0) + hours);
  }
  for (const person of byPerson.values()) {
    let regular = 0;
    let overtime = 0;
    for (const [key, hours] of weekHours) {
      if (!key.startsWith(`${person.userId}:`)) continue;
      regular += Math.min(hours, 40);
      overtime += Math.max(0, hours - 40);
    }
    person.regular = regular;
    person.overtime = overtime;
  }
  return [...byPerson.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function dailySubtotals(entries: HoursEntry[], timeZone: string) {
  const days = new Map<string, number>();
  for (const entry of entries) {
    const key = dateKeyInZone(entry.clockIn, timeZone);
    days.set(key, (days.get(key) ?? 0) + entryHours(entry));
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, hours]) => ({ date, hours }));
}

export function timesheetCsv(
  entries: {
    userName: string;
    clockIn: Date;
    clockOut: Date | null;
    jobLabel: string;
    status: string;
    notes: string;
  }[],
) {
  const header = "Person,Clock in,Clock out,Hours,Job,Status,Notes";
  const lines = entries.map((entry) =>
    [
      entry.userName,
      entry.clockIn.toISOString(),
      entry.clockOut?.toISOString() ?? "",
      entryHours(entry).toFixed(2),
      entry.jobLabel,
      entry.status,
      entry.notes,
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  );
  return [header, ...lines].join("\n");
}

export { addDateKey };
