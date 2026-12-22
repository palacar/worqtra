import { notFound, redirect } from "next/navigation";
import { formatAddress } from "@/lib/format";
import { statusLabel } from "@/lib/labels";
import { getJob } from "@/server/jobs";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Print job" };

export default async function JobPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") redirect("/dashboard");
  const job = await getJob(viewer, (await params).id);
  if (!job) notFound();
  return (
    <main className="mx-auto max-w-2xl bg-white p-8 text-[#0f172a]">
      <p className="text-xs uppercase tracking-[0.16em] text-copper">{job.number}</p>
      <h1 className="font-serif text-4xl">{job.title}</h1>
      <p className="mt-2 text-sm text-[#64748b]">
        {job.client.name} · {statusLabel(job.status)}
      </p>
      {job.property ? <p className="mt-2 whitespace-pre-wrap text-sm">{formatAddress(job.property)}</p> : null}
      {job.description ? <p className="mt-6 whitespace-pre-wrap text-sm">{job.description}</p> : null}
      {job.estimate?.lines?.length ? (
        <ul className="mt-6 space-y-1 text-sm">
          {job.estimate.lines.map((line) => (
            <li key={line.id}>
              {line.description} · {Number(line.quantity)}
            </li>
          ))}
        </ul>
      ) : null}
      {job.signedAt ? <p className="mt-6 text-sm">Signed by {job.signedByName}</p> : null}
      <script dangerouslySetInnerHTML={{ __html: "window.print()" }} />
    </main>
  );
}
