import type { Viewport } from "next";
import { notFound } from "next/navigation";
import { CompanyBrandMark } from "@/components/company-brand-mark";
import { PublicRequestForm } from "@/components/public-request-form";
import { companyIconMetadata } from "@/lib/company-icons";
import { companyLogoSrc } from "@/lib/storage";
import { getPublicForm } from "@/server/forms";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const form = await getPublicForm((await params).id);
  return {
    title: { absolute: form ? `${form.name} · ${form.company.name}` : "Request form" },
    ...(form ? companyIconMetadata(form.company) : {}),
  };
}

export async function generateViewport({ params }: { params: Promise<{ id: string }> }): Promise<Viewport> {
  const form = await getPublicForm((await params).id);
  return { themeColor: form?.company.brandColor || "#334155" };
}

export default async function PublicFormPage({ params }: { params: Promise<{ id: string }> }) {
  const form = await getPublicForm((await params).id);
  if (!form) notFound();
  return (
    <main className="min-h-screen bg-[#f8fafc] px-4 py-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-5">
          <CompanyBrandMark
            companyName={form.company.name}
            logoUrl={companyLogoSrc(form.company)}
            nameClassName="font-serif text-2xl"
            logoClassName="h-12 w-auto max-w-[12rem]"
          />
        </div>
        <h1 className="mb-4 font-serif text-3xl" style={{ color: form.company.brandColor }}>
          {form.name}
        </h1>
        <PublicRequestForm
          formId={form.id}
          brandColor={form.company.brandColor}
          fields={form.fields.map((field) => ({
            id: field.id,
            section: field.section,
            kind: field.kind,
            label: field.label,
            helpText: field.helpText,
            required: field.required,
            options: JSON.parse(field.options || "[]") as string[],
          }))}
        />
      </div>
    </main>
  );
}
