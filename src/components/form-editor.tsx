"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveFormAction } from "@/server/form-actions";
import type { FormFieldInput } from "@/server/forms";

const KINDS = [
  ["SHORT", "Short answer"],
  ["LONG", "Long answer"],
  ["DROPDOWN_MULTI", "Dropdown (multiple)"],
  ["DROPDOWN_SINGLE", "Dropdown (single)"],
  ["CHECKBOX", "Checkbox"],
  ["RADIO", "Radio"],
  ["NUMBER", "Number"],
  ["UPLOAD", "Upload images"],
  ["YESNO", "Yes/No toggle"],
  ["DATE", "Date picker"],
] as const;

export function FormEditor({
  formId,
  initial,
}: {
  formId: string;
  initial: { name: string; successMessage: string; notifyEmails: string; requestTag: string; fields: FormFieldInput[] };
}) {
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [name, setName] = useState(initial.name);
  const [successMessage, setSuccessMessage] = useState(initial.successMessage);
  const [notifyEmails, setNotifyEmails] = useState(initial.notifyEmails);
  const [requestTag, setRequestTag] = useState(initial.requestTag);
  const [fields, setFields] = useState(initial.fields);
  const [message, setMessage] = useState<string | null>(null);
  const sections = useMemo(() => [...new Set(fields.map((field) => field.section || "Questions"))], [fields]);

  function update(index: number, patch: Partial<FormFieldInput>) {
    setFields((current) => current.map((field, fieldIndex) => (fieldIndex === index ? { ...field, ...patch } : field)));
  }

  function move(index: number, direction: -1 | 1) {
    setFields((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((field, sortOrder) => ({ ...field, sortOrder }));
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={mode === "edit" ? "default" : "outline"} onClick={() => setMode("edit")}>
          Edit
        </Button>
        <Button type="button" variant={mode === "preview" ? "default" : "outline"} onClick={() => setMode("preview")}>
          Preview
        </Button>
        <Button type="button" variant={device === "desktop" ? "default" : "outline"} onClick={() => setDevice("desktop")}>
          Desktop
        </Button>
        <Button type="button" variant={device === "mobile" ? "default" : "outline"} onClick={() => setDevice("mobile")}>
          Mobile
        </Button>
      </div>
      <div className={device === "mobile" ? "mx-auto max-w-[390px]" : ""}>
        {mode === "preview" ? (
          <div className="space-y-4 rounded-2xl border border-line bg-paper p-4">
            <h2 className="font-serif text-2xl">{name}</h2>
            {sections.map((section) => (
              <section key={section} className="space-y-3">
                <h3 className="text-sm font-medium">{section}</h3>
                {fields
                  .filter((field) => (field.section || "Questions") === section)
                  .map((field) => (
                    <div key={`${field.label}-${field.sortOrder}`}>
                      <Label>
                        {field.label}
                        {field.required ? " *" : ""}
                      </Label>
                      {field.helpText ? <p className="text-xs text-stone-500">{field.helpText}</p> : null}
                      {field.kind === "LONG" ? <Textarea disabled /> : <Input disabled placeholder={field.kind === "DATE" ? "Date" : field.label} />}
                    </div>
                  ))}
              </section>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 rounded-2xl border border-line bg-paper p-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="form-name">Form name</Label>
                <Input id="form-name" value={name} onChange={(event) => setName(event.target.value)} />
              </div>
              <div>
                <Label htmlFor="form-tag">Request type or tag</Label>
                <Input id="form-tag" value={requestTag} onChange={(event) => setRequestTag(event.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="form-success">Success message</Label>
                <Textarea id="form-success" value={successMessage} onChange={(event) => setSuccessMessage(event.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="form-notify">Notify recipients</Label>
                <Input id="form-notify" value={notifyEmails} onChange={(event) => setNotifyEmails(event.target.value)} placeholder="office@company.com" />
              </div>
            </div>
            {fields.map((field, index) => (
              <div key={`${field.kind}-${index}`} className="space-y-2 rounded-2xl border border-line bg-paper p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs uppercase tracking-[0.14em] text-stone-500">{field.kind === "CONTACT" ? "Contact information" : field.kind.replaceAll("_", " ")}</p>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => move(index, -1)}>
                      Up
                    </Button>
                    <Button type="button" variant="outline" onClick={() => move(index, 1)}>
                      Down
                    </Button>
                    {field.kind !== "CONTACT" ? (
                      <Button type="button" variant="ghost" onClick={() => setFields((current) => current.filter((_, fieldIndex) => fieldIndex !== index))}>
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>
                {field.kind !== "CONTACT" ? (
                  <Input value={field.section} onChange={(event) => update(index, { section: event.target.value })} placeholder="Section" />
                ) : null}
                <Input value={field.label} onChange={(event) => update(index, { label: event.target.value })} />
                <Input value={field.helpText} onChange={(event) => update(index, { helpText: event.target.value })} placeholder="Help text" />
                {field.kind.includes("DROPDOWN") || field.kind === "RADIO" || field.kind === "CHECKBOX" ? (
                  <Input
                    value={field.options.join(", ")}
                    onChange={(event) => update(index, { options: event.target.value.split(",").map((item) => item.trim()) })}
                    placeholder="Options, separated by commas"
                  />
                ) : null}
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={field.required} onChange={(event) => update(index, { required: event.target.checked })} />
                  Required
                </label>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setFields((current) => [
                    ...current,
                    { section: "New section", kind: "SHORT", contactKey: "", label: "New question", helpText: "", required: false, options: [], sortOrder: current.length },
                  ])
                }
              >
                Add section
              </Button>
              {KINDS.map(([kind, label]) => (
                <Button
                  key={kind}
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setFields((current) => [
                      ...current,
                      { section: current.at(-1)?.section || "Questions", kind, contactKey: "", label, helpText: "", required: false, options: kind.includes("DROPDOWN") || kind === "RADIO" || kind === "CHECKBOX" ? ["Option 1"] : [], sortOrder: current.length },
                    ])
                  }
                >
                  {label}
                </Button>
              ))}
            </div>
            <Button
              type="button"
              onClick={() => {
                void saveFormAction(formId, { name, successMessage, notifyEmails, requestTag, fields }).then((result) => {
                  setMessage(result.ok ? "Form saved." : result.error);
                });
              }}
            >
              Save form
            </Button>
            {message ? <p className="text-sm text-stone-600">{message}</p> : null}
          </div>
        )}
      </div>
    </div>
  );
}
