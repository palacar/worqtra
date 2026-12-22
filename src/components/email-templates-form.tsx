"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { resetEmailTemplateAction, updateEmailTemplatesAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_INVOICE_EMAIL_BODY,
  DEFAULT_INVOICE_EMAIL_SUBJECT,
  DEFAULT_QUOTE_EMAIL_BODY,
  DEFAULT_QUOTE_EMAIL_SUBJECT,
  EMAIL_MERGE_VARIABLES,
} from "@/lib/email-templates";

type Templates = {
  quoteEmailSubject: string;
  quoteEmailBody: string;
  invoiceEmailSubject: string;
  invoiceEmailBody: string;
};

export function EmailTemplatesForm({ templates }: { templates: Templates }) {
  const router = useRouter();
  const [values, setValues] = useState(templates);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setValues(templates);
  }, [templates]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await updateEmailTemplatesAction(values);
    setPending(false);
    if (!result.ok) {
      setError(result.error ?? "The email templates could not be saved.");
      return;
    }
    router.refresh();
  }

  async function reset(kind: "quote" | "invoice") {
    setPending(true);
    setError(null);
    const result = await resetEmailTemplateAction(kind);
    setPending(false);
    if (!result.ok) {
      setError(result.error ?? "The template could not be reset.");
      return;
    }
    setValues((current) =>
      kind === "quote"
        ? { ...current, quoteEmailSubject: DEFAULT_QUOTE_EMAIL_SUBJECT, quoteEmailBody: DEFAULT_QUOTE_EMAIL_BODY }
        : { ...current, invoiceEmailSubject: DEFAULT_INVOICE_EMAIL_SUBJECT, invoiceEmailBody: DEFAULT_INVOICE_EMAIL_BODY },
    );
    router.refresh();
  }

  return (
    <form className="space-y-5" onSubmit={(event) => void save(event)}>
      <div>
        <h2 className="font-serif text-2xl">Email Templates</h2>
        <p className="mt-1 text-sm text-stone-600">
          These messages fill the Email Quote and Email Invoice windows. You can still edit a message before it is sent.
        </p>
        <p className="mt-2 text-sm text-stone-600">
          Merge variables: {EMAIL_MERGE_VARIABLES.join(", ")}
        </p>
      </div>
      <TemplateFields
        title="Quote email"
        subjectId="quoteEmailSubject"
        bodyId="quoteEmailBody"
        subject={values.quoteEmailSubject}
        body={values.quoteEmailBody}
        onSubject={(quoteEmailSubject) => setValues((current) => ({ ...current, quoteEmailSubject }))}
        onBody={(quoteEmailBody) => setValues((current) => ({ ...current, quoteEmailBody }))}
        onReset={() => void reset("quote")}
        pending={pending}
      />
      <TemplateFields
        title="Invoice email"
        subjectId="invoiceEmailSubject"
        bodyId="invoiceEmailBody"
        subject={values.invoiceEmailSubject}
        body={values.invoiceEmailBody}
        onSubject={(invoiceEmailSubject) => setValues((current) => ({ ...current, invoiceEmailSubject }))}
        onBody={(invoiceEmailBody) => setValues((current) => ({ ...current, invoiceEmailBody }))}
        onReset={() => void reset("invoice")}
        pending={pending}
      />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button disabled={pending}>Save email templates</Button>
    </form>
  );
}

function TemplateFields({
  title,
  subjectId,
  bodyId,
  subject,
  body,
  onSubject,
  onBody,
  onReset,
  pending,
}: {
  title: string;
  subjectId: string;
  bodyId: string;
  subject: string;
  body: string;
  onSubject: (value: string) => void;
  onBody: (value: string) => void;
  onReset: () => void;
  pending: boolean;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium text-[#0f172a]">{title}</h3>
        <Button type="button" variant="outline" disabled={pending} onClick={onReset}>
          Reset to Default
        </Button>
      </div>
      <div>
        <Label htmlFor={subjectId}>Subject</Label>
        <Input id={subjectId} value={subject} onChange={(event) => onSubject(event.target.value)} />
      </div>
      <div>
        <Label htmlFor={bodyId}>Message</Label>
        <Textarea id={bodyId} className="min-h-36 bg-white" value={body} onChange={(event) => onBody(event.target.value)} />
      </div>
    </div>
  );
}
