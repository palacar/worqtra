import { redirect } from "next/navigation";

export default async function FormEditorRedirectPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/settings/forms/${(await params).id}`);
}
