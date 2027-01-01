import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { formatWhen } from "@/lib/dates";
import { listBackups } from "@/server/backups";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Backups" };

export default async function BackupsPage() {
  const viewer = await requireMasterViewer();
  if (!viewer.isMasterOwner) redirect("/master");
  const { files, last } = await listBackups();
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Worqtra platform"
        title="Backups"
        description="Nightly logical Postgres dumps are streamed to the web disk. The last 7 daily files and 4 weekly files are kept. Only the owner master can download them."
      />
      <div className="rounded-2xl border border-line bg-paper p-4 text-sm">
        <p className="font-medium">{last?.ok ? "Last backup succeeded" : last ? "Last backup failed" : "No backup has run yet"}</p>
        <p className="text-stone-600">{last ? `${last.filename} · ${formatWhen(last.finishedAt ?? last.startedAt, true)}` : "The reminder cron starts a backup after 2:00 AM Chicago time."}</p>
        {last?.error ? <p className="mt-1 text-red-700">{last.error}</p> : null}
      </div>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-paper">
        {files.map((file) => (
          <li key={file.name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span>
              {file.name}
              <span className="block text-stone-500">{Math.round(file.bytes / 1024)} KB · {formatWhen(file.modifiedAt, true)}</span>
            </span>
            <a className="text-copper" href={`/api/master/backups/${encodeURIComponent(file.name)}`}>Download</a>
          </li>
        ))}
        {files.length === 0 ? <li className="px-4 py-3 text-sm text-stone-500">No backup files yet.</li> : null}
      </ul>
    </div>
  );
}
