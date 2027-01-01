"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { asActionError } from "@/server/errors";
import { createForm, deleteForm, duplicateForm, saveForm, setDefaultForm, type FormFieldInput } from "@/server/forms";
import { requireViewer } from "@/server/viewer";

export async function createFormAction() {
  const viewer = await requireViewer();
  const form = await createForm(viewer);
  redirect(`/settings/forms/${form.id}`);
}

export async function saveFormAction(
  id: string,
  input: { name: string; successMessage: string; notifyEmails: string; requestTag: string; fields: FormFieldInput[] },
) {
  const viewer = await requireViewer();
  try {
    await saveForm(viewer, id, input);
    revalidatePath("/forms");
    revalidatePath("/settings/forms");
    revalidatePath(`/forms/${id}`);
    revalidatePath(`/settings/forms/${id}`);
    return { ok: true as const };
  } catch (error) {
    return asActionError(error) ?? { ok: false as const, error: "The form could not be saved." };
  }
}

export async function setDefaultFormAction(id: string) {
  const viewer = await requireViewer();
  await setDefaultForm(viewer, id);
  revalidatePath("/forms");
  revalidatePath("/settings/forms");
}

export async function duplicateFormAction(id: string) {
  const viewer = await requireViewer();
  const copy = await duplicateForm(viewer, id);
  redirect(`/settings/forms/${copy.id}`);
}

export async function deleteFormAction(id: string) {
  const viewer = await requireViewer();
  await deleteForm(viewer, id);
  revalidatePath("/forms");
  revalidatePath("/settings/forms");
  redirect("/settings/forms");
}
