import { PageHeader } from "@/components/page-header";
import { PipelineBoard } from "@/components/pipeline-board";
import { getPipeline } from "@/server/pipeline-data";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  const viewer = await requireViewer();
  const cards = await getPipeline(viewer);
  return (
    <div>
      <PageHeader
        eyebrow="Work"
        title="Pipeline"
        description="Drag a card forward: a request becomes an estimate, an approved estimate becomes a job, and a finished job moves to collections. Paid only happens when money is recorded."
        action={{ href: "/requests/new", label: "New request" }}
      />
      <PipelineBoard cards={cards} />
    </div>
  );
}
