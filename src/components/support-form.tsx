"use client";

import { useState } from "react";
import { submitSupportTicketAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function SupportForm({ companyName, email }: { companyName: string; email: string }) {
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
      <h2 className="font-serif text-2xl">Support</h2>
      <p className="text-sm text-stone-600">Send a note to Worqtra. We will follow up at the email you enter.</p>
      <div>
        <Label htmlFor="support-company">Company Name</Label>
        <Input id="support-company" value={name} onChange={(event) => setName(event.target.value)} required />
      </div>
      <div>
        <Label htmlFor="support-email">Email Address</Label>
        <Input id="support-email" type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} required />
      </div>
      <div>
        <Label htmlFor="support-message">How can we help?</Label>
        <Textarea id="support-message" value={message} onChange={(event) => setMessage(event.target.value)} required />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {done ? <p className="text-sm text-moss">Thanks. Your support request was sent to Worqtra.</p> : null}
      <Button disabled={pending}>{pending ? "Sending…" : "Submit"}</Button>
    </form>
  );
}
