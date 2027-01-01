import { prisma } from "@/lib/db";
import { assertCompany, type Viewer } from "@/lib/guards";
import { formatWhen } from "@/lib/dates";

export type RequestPanelData = {
  id: string;
  number: string;
  title: string;
  requestedAt: string;
  description: string;
  answers: { label: string; value: string }[];
  workOrderNumber: string | null;
  priority: string | null;
  accessNotes: string;
  photos: { id: string; storageKey: string; caption: string }[];
};

function answerRows(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    return Object.entries(parsed as Record<string, unknown>)
      .map(([label, value]) => ({
        label,
        value: Array.isArray(value) ? value.map(String).join(", ") : String(value ?? ""),
      }))
      .filter((row) => row.value.trim());
  } catch {
    return [];
  }
}

export async function loadRequestPanel(viewer: Viewer, requestId: string | null | undefined): Promise<RequestPanelData | null> {
  if (!requestId || !viewer.companyId) return null;
  const companyId = assertCompany(viewer);
  const request = await prisma.request.findFirst({
    where: { id: requestId, companyId },
    include: {
      property: { select: { accessNotes: true } },
      fieldPhotos: { orderBy: { createdAt: "asc" }, take: 24 },
      jobs: { select: { workOpportunity: { select: { workOrderNumber: true } } }, take: 5 },
    },
  });
  if (!request) return null;
  const submission = await prisma.formSubmission.findFirst({
    where: { companyId, requestId: request.id },
    orderBy: { createdAt: "desc" },
    select: { answers: true, formId: true },
  });
  const fields = submission
    ? await prisma.formField.findMany({ where: { formId: submission.formId }, select: { id: true, label: true } })
    : [];
  const labels = new Map(fields.map((field) => [field.id, field.label]));
  const workOrderNumber = request.jobs.map((job) => job.workOpportunity?.workOrderNumber).find(Boolean) ?? null;
  return {
    id: request.id,
    number: request.number,
    title: request.title,
    requestedAt: formatWhen(request.createdAt),
    description: request.description,
    answers: submission
      ? answerRows(submission.answers).map((row) => ({ label: labels.get(row.label) || row.label, value: row.value }))
      : [],
    workOrderNumber,
    priority: null,
    accessNotes: request.property?.accessNotes?.trim() || "",
    photos: request.fieldPhotos.map((photo) => ({
      id: photo.id,
      storageKey: photo.storageKey,
      caption: photo.caption || photo.originalName || "Request photo",
    })),
  };
}
