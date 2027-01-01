import { notFound } from "next/navigation";
import { FormEditor } from "@/components/form-editor";
import { FormShare } from "@/components/form-share";
import { PageHeader } from "@/components/page-header";
import { getForm } from "@/server/forms";
import { appBaseUrl } from "@/server/url";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Edit form" };

export default async function FormEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const form = await getForm(viewer, (await params).id);
  if (!form) notFound();
  const publicUrl = `${await appBaseUrl()}/p/forms/${form.id}`;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Forms" title={form.name} description="Edit the questions, preview the public form, and share the link." />
      <FormEditor
        formId={form.id}
        initial={{
          name: form.name,
          successMessage: form.successMessage,
          notifyEmails: form.notifyEmails,
          requestTag: form.requestTag,
          fields: form.fields.map((field) => ({
            id: field.id,
            section: field.section,
            kind: field.kind,
            contactKey: field.contactKey,
            label: field.label,
            helpText: field.helpText,
            required: field.required,
            options: JSON.parse(field.options || "[]") as string[],
            sortOrder: field.sortOrder,
          })),
        }}
      />
      <div id="share">
        <FormShare publicUrl={publicUrl} formId={form.id} />
      </div>
    </div>
  );
}
