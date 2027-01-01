"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Field = {
  id: string;
  section: string;
  kind: string;
  label: string;
  helpText: string;
  required: boolean;
  options: string[];
};

export function PublicRequestForm({ formId, fields, brandColor }: { formId: string; fields: Field[]; brandColor: string }) {
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [photos, setPhotos] = useState<File[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sections = [...new Set(fields.map((field) => field.section || "Questions"))];

  if (done) return <p className="rounded-xl border border-[#e2e8f0] bg-white p-4 text-sm">{done}</p>;

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        data.set("answers", JSON.stringify(answers));
        for (const photo of photos) data.append("photos", photo);
        setPending(true);
        void fetch(`/api/p/forms/${formId}`, { method: "POST", body: data })
          .then(async (response) => {
            const payload = (await response.json()) as { ok?: boolean; error?: string; successMessage?: string };
            setPending(false);
            if (!response.ok || !payload.ok) {
              setError(payload.error || "The form could not be sent.");
              return;
            }
            setDone(payload.successMessage || "Thanks. We received your request.");
          })
          .catch(() => {
            setPending(false);
            setError("The form could not be sent.");
          });
      }}
    >
      <input className="hidden" name="website" tabIndex={-1} autoComplete="off" />
      {sections.map((section) => (
        <section key={section} className="space-y-3 rounded-xl border border-[#e2e8f0] bg-white p-4">
          <h2 className="font-serif text-xl">{section}</h2>
          {fields
            .filter((field) => (field.section || "Questions") === section)
            .map((field) => (
              <div key={field.id}>
                <Label htmlFor={field.id}>
                  {field.label}
                  {field.required ? " *" : ""}
                </Label>
                {field.helpText ? <p className="text-xs text-[#64748b]">{field.helpText}</p> : null}
                {field.kind === "LONG" ? (
                  <Textarea id={field.id} required={field.required} onChange={(event) => setAnswers((current) => ({ ...current, [field.id]: event.target.value }))} />
                ) : field.kind === "UPLOAD" ? (
                  <Input id={field.id} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(event) => setPhotos([...(event.target.files ?? [])])} />
                ) : field.kind === "YESNO" ? (
                  <select id={field.id} className="mt-1 h-10 w-full rounded-lg border border-[#e2e8f0] px-3 text-sm" required={field.required} onChange={(event) => setAnswers((current) => ({ ...current, [field.id]: event.target.value }))}>
                    <option value="">Choose</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                ) : field.kind === "DROPDOWN_SINGLE" || field.kind === "RADIO" ? (
                  <select id={field.id} className="mt-1 h-10 w-full rounded-lg border border-[#e2e8f0] px-3 text-sm" required={field.required} onChange={(event) => setAnswers((current) => ({ ...current, [field.id]: event.target.value }))}>
                    <option value="">Choose</option>
                    {field.options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                ) : field.kind === "DROPDOWN_MULTI" || field.kind === "CHECKBOX" ? (
                  <div className="mt-1 space-y-1">
                    {field.options.map((option) => (
                      <label key={option} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          onChange={(event) =>
                            setAnswers((current) => {
                              const selected = new Set(Array.isArray(current[field.id]) ? current[field.id] : []);
                              if (event.target.checked) selected.add(option);
                              else selected.delete(option);
                              return { ...current, [field.id]: [...selected] };
                            })
                          }
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                ) : (
                  <Input
                    id={field.id}
                    type={field.kind === "NUMBER" ? "number" : field.kind === "DATE" ? "date" : "text"}
                    required={field.required}
                    onChange={(event) => setAnswers((current) => ({ ...current, [field.id]: event.target.value }))}
                  />
                )}
              </div>
            ))}
        </section>
      ))}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button type="submit" disabled={pending} style={{ background: brandColor }}>
        {pending ? "Sending…" : "Submit"}
      </Button>
    </form>
  );
}
