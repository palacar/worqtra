"use server";

import { revalidatePath } from "next/cache";
import { AuthError } from "@/lib/guards";
import { addFieldNote, deleteFieldPhoto } from "@/server/field";
import { requireViewer } from "@/server/viewer";

function refresh(jobId?: string | null, requestId?: string | null) {
  if (jobId) revalidatePath(`/jobs/${jobId}`);
  if (requestId) revalidatePath(`/requests/${requestId}`);
}

export async function addFieldNoteAction(input: { jobId?: string | null; requestId?: string | null; body: string }) {
  const viewer = await requireViewer();
  try {
    await addFieldNote(viewer, input, input.body);
    refresh(input.jobId, input.requestId);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof AuthError ? error.message : "The note could not be saved." };
  }
}

export async function deleteFieldPhotoAction(photoId: string, jobId?: string | null, requestId?: string | null) {
  const viewer = await requireViewer();
  try {
    await deleteFieldPhoto(viewer, photoId);
    refresh(jobId, requestId);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof AuthError ? error.message : "The photo could not be deleted." };
  }
}
