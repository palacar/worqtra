import { notFound, redirect } from "next/navigation";
import { companyHeaderLines, descriptionBlocks } from "@/lib/document-brand";
import { recipientBlock } from "@/lib/present";
import { statusLabel } from "@/lib/labels";
import { readUploadDataUrl } from "@/lib/storage";
import { getJob } from "@/server/jobs";
import { documentCustomFields } from "@/server/document-fields";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Print job" };

export default async function JobPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") redirect("/dashboard");
  const job = await getJob(viewer, (await params).id);
  if (!job) notFound();
  const header = companyHeaderLines(job.company);
  const logoUrl = readUploadDataUrl(job.company.logoPath);
  const message = job.clientMessage?.trim() || "";
  const customFields = await documentCustomFields(job.id);
  const recipient = recipientBlock(job.client, job.property);
  return (
    <main className="mx-auto max-w-3xl bg-white p-8 text-[#1a1a1a]">
      <header className="flex items-start gap-4 border-b border-stone-200 pb-4">
        {logoUrl ? (
          // Company logos are uploaded files, not remote optimized assets.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt={job.company.name} className="h-[42px] w-[135px] object-contain object-left" />
        ) : (
          <p className="max-w-[180px] text-[13.5px] font-bold leading-tight">{job.company.name}</p>
        )}
        <div className="min-w-0 flex-1 pt-0.5 text-xs text-stone-600">
          {header.address ? <p>{header.address}</p> : null}
          {header.contact ? <p>{header.contact}</p> : null}
        </div>
      </header>
      <p className="mt-5 text-xs uppercase tracking-[0.16em] text-stone-500">{job.number}</p>
      <h1 className="text-3xl font-bold">{job.title}</h1>
      <p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-[#3a3a3a]">Recipient:</p>
      <p className="mt-1 text-[17px] font-bold leading-tight">{recipient.recipientName}</p>
      {recipient.billingLines.map((line) => <p key={line} className="text-sm">{line}</p>)}
      {recipient.serviceLines.length ? (
        <div className="mt-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#3a3a3a]">Service address:</p>
          {recipient.serviceLines.map((line) => <p key={line} className="text-sm">{line}</p>)}
        </div>
      ) : null}
      <p className="mt-2 text-sm text-stone-600">{statusLabel(job.status)}</p>
      {job.clientWorkOrder.trim() ? <p className="mt-2 text-sm">Work order # {job.clientWorkOrder.trim()}</p> : null}
      {customFields.map((field) => (
        <p key={field.label} className="mt-1 text-sm">{field.label} {field.value}</p>
      ))}
      {job.description ? <JobText body={job.description} /> : null}
      {job.estimate?.lines?.length ? (
        <ul className="mt-6 space-y-1 text-sm">
          {job.estimate.lines.map((line) => (
            <li key={line.id}>
              {line.description} · {Number(line.quantity)}
            </li>
          ))}
        </ul>
      ) : null}
      {message ? <JobText body={message} /> : null}
      {job.terms?.trim() ? <JobText body={job.terms} /> : null}
      {job.signedAt ? <p className="mt-6 text-sm">Signed by {job.signedByName}</p> : null}
      <script dangerouslySetInnerHTML={{ __html: "window.print()" }} />
    </main>
  );
}

function JobText({ body }: { body: string }) {
  return (
    <div className="mt-6 space-y-1 text-sm">
      {descriptionBlocks(body).map((block, index) => (
        <p key={index} className={block.heading ? "font-bold" : "whitespace-pre-wrap"}>
          {block.text || "\u00a0"}
        </p>
      ))}
    </div>
  );
}
