import { notFound, redirect } from "next/navigation";
import { formatWhen } from "@/lib/dates";
import { formatAddress } from "@/lib/format";
import { getRequest } from "@/server/requests";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Print request" };

export default async function RequestPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") redirect("/dashboard");
  const request = await getRequest(viewer, (await params).id);
  if (!request) notFound();
  return (
    <main className="mx-auto max-w-2xl bg-white p-8 text-[#0f172a]">
      <p className="text-xs uppercase tracking-[0.16em] text-copper">{request.number}</p>
      <h1 className="font-serif text-4xl">{request.title}</h1>
      <p className="mt-2 text-sm text-[#64748b]">
        {request.client.name} · {formatWhen(request.createdAt)}
      </p>
      {request.property ? <p className="mt-2 whitespace-pre-wrap text-sm">{formatAddress(request.property)}</p> : null}
      {request.description ? <p className="mt-6 whitespace-pre-wrap text-sm">{request.description}</p> : null}
      <script dangerouslySetInnerHTML={{ __html: "window.print()" }} />
    </main>
  );
}
