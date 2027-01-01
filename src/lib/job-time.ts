import { hoursBetween } from "@/lib/format";

export type JobTimeRow = {
  userId: string;
  userName: string;
  jobId: string | null;
  jobLabel: string;
  checkInAt: Date;
  checkOutAt: Date | null;
  outcome: string | null;
  notes: string;
};

export function jobTimeHours(row: { checkInAt: Date; checkOutAt: Date | null }) {
  return row.checkOutAt ? hoursBetween(row.checkInAt, row.checkOutAt) : 0;
}

export function summarizeJobTime(rows: JobTimeRow[]) {
  const byJob = new Map<string, { key: string; label: string; hours: number }>();
  const byPerson = new Map<string, { userId: string; name: string; hours: number }>();
  let total = 0;
  for (const row of rows) {
    const hours = jobTimeHours(row);
    total += hours;
    const jobKey = row.jobId ?? `request:${row.jobLabel}`;
    const job = byJob.get(jobKey) ?? { key: jobKey, label: row.jobLabel, hours: 0 };
    job.hours += hours;
    byJob.set(jobKey, job);
    const person = byPerson.get(row.userId) ?? { userId: row.userId, name: row.userName, hours: 0 };
    person.hours += hours;
    byPerson.set(row.userId, person);
  }
  return {
    total,
    jobs: [...byJob.values()].sort((a, b) => a.label.localeCompare(b.label)),
    people: [...byPerson.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export function jobTimeCsv(rows: JobTimeRow[]) {
  const header = "Person,Job,Check in,Check out,Hours,Outcome,Notes";
  const lines = rows.map((row) =>
    [
      row.userName,
      row.jobLabel,
      row.checkInAt.toISOString(),
      row.checkOutAt?.toISOString() ?? "",
      jobTimeHours(row).toFixed(2),
      row.outcome ?? "",
      row.notes,
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  );
  return [header, ...lines].join("\n");
}
