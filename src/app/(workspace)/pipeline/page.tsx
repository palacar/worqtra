import { PageHeader } from "@/components/page-header";
import { PipelineBoard } from "@/components/pipeline-board";
import { getPipeline } from "@/server/pipeline-data";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";

export const metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  const viewer = await requireViewer();
  const cards = await getPipeline(viewer);
  const blocked = await createsBlocked(viewer);
  return (
    <div>
      <PageHeader
        eyebrow="Work"
        title="Pipeline"
        description="Drag a card forward: a request becomes an estimate, an approved estimate becomes a job, and a finished job moves to collections. Paid only happens when money is recorded."
        action={blocked ? undefined : { href: "/requests/new", label: "New request" }}
      />
      {blocked ? <div className="mb-4"><SuspendedCreateNotice /></div> : null}
      <PipelineBoard cards={cards} />
    </div>
  );
}
