import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { SupportInboxActions } from "@/components/support-inbox-actions";
import { Button } from "@/components/ui/button";
import { formatWhen } from "@/lib/dates";
import { listSupportTickets } from "@/server/support";
import { requireMasterViewer } from "@/server/viewer";
import { openWorkspaceAction } from "@/server/actions";

export const metadata = { title: "Support inbox" };

export default async function MasterSupportPage() {
  const viewer = await requireMasterViewer("companies");
  const tickets = await listSupportTickets(viewer);
  return (
    <div>
      <PageHeader eyebrow="Platform" title="Support Inbox" description="Messages companies send from Settings. Open a workspace to help, then mark the ticket resolved." />
      <div className="space-y-3">
        {tickets.map((ticket) => (
          <article key={ticket.id} className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium text-[#0f172a]">{ticket.companyName}</p>
                <p className="text-sm text-stone-500">
                  {ticket.contactEmail} · {formatWhen(ticket.createdAt, true)} · {ticket.status === "OPEN" ? "Open" : "Resolved"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/master/companies/${ticket.companyId}`}>Company page</Link>
                </Button>
                <form
                  action={async () => {
                    "use server";
                    await openWorkspaceAction(ticket.companyId);
                  }}
                >
                  <Button size="sm" type="submit">
                    Open Workspace
                  </Button>
                </form>
              </div>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm text-stone-700">{ticket.message}</p>
            <div className="mt-3">
              <SupportInboxActions id={ticket.id} status={ticket.status} />
            </div>
          </article>
        ))}
        {tickets.length === 0 ? <p className="rounded-2xl border border-line bg-paper px-4 py-8 text-center text-sm text-stone-500">No support tickets yet.</p> : null}
      </div>
    </div>
  );
}
