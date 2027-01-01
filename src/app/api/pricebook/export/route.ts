import { listPricebook, pricebookCsv } from "@/server/pricebook";
import { requireViewer } from "@/server/viewer";

export async function GET() {
  const viewer = await requireViewer();
  const items = await listPricebook(viewer);
  return new Response(pricebookCsv(items), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": "attachment; filename=pricing-guide.csv" },
  });
}
