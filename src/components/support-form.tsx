"use client";

import { useState } from "react";
import { submitSupportTicketAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function SupportForm({
  companyName,
  email,
  copy,
}: {
  companyName: string;
  email: string;
  copy?: {
    supportTitle: string;
    supportHelp: string;
    companyName: string;
    emailAddress: string;
    howCanWeHelp: string;
    submit: string;
    sending: string;
    supportThanks: string;
  };
}) {
  const labels = copy ?? {
    supportTitle: "Support",
    supportHelp: "Send a note to Worqtra. We will follow up at the email you enter.",
    companyName: "Company Name",
    emailAddress: "Email Address",
    howCanWeHelp: "How can we help?",
    submit: "Submit",
    sending: "Sending…",
    supportThanks: "Thanks. Your support request was sent to Worqtra.",
  };
  const [name, setName] = useState(companyName);
  const [contactEmail, setContactEmail] = useState(email);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await submitSupportTicketAction({ companyName: name, contactEmail, message });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDone(true);
    setMessage("");
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-5">
      <h2 className="font-serif text-2xl">{labels.supportTitle}</h2>
      <p className="text-sm text-stone-600">{labels.supportHelp}</p>
      <div>
        <Label htmlFor="support-company">{labels.companyName}</Label>
        <Input id="support-company" value={name} onChange={(event) => setName(event.target.value)} required />
      </div>
      <div>
        <Label htmlFor="support-email">{labels.emailAddress}</Label>
        <Input id="support-email" type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} required />
      </div>
      <div>
        <Label htmlFor="support-message">{labels.howCanWeHelp}</Label>
        <Textarea id="support-message" value={message} onChange={(event) => setMessage(event.target.value)} required />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {done ? <p className="text-sm text-moss">{labels.supportThanks}</p> : null}
      <Button disabled={pending}>{pending ? labels.sending : labels.submit}</Button>
    </form>
  );
}
