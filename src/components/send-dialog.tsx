"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendEstimateAction, sendInvoiceAction } from "@/server/actions";

export function SendDialog({
  kind,
  id,
  defaultTo,
  label,
}: {
  kind: "estimate" | "invoice";
  id: string;
  defaultTo: string;
  label: string;
}) {
  const router = useRouter();
  const [to, setTo] = useState(defaultTo);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ link: string; delivery: string; error: string | null } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const response = kind === "estimate" ? await sendEstimateAction(id, { to, note }) : await sendInvoiceAction(id, { to, note });
    setPending(false);
    if (!response.ok) {
      setError(response.error);
      return;
    }
    setResult({ link: response.link, delivery: response.delivery, error: response.error });
    router.refresh();
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Email this {kind}</DialogTitle>
          <DialogDescription>
            The client gets a private link to view it. Without SMTP, Fieldline records the message and marks it sent in stub mode.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <Label htmlFor="to">To</Label>
            <Input id="to" type="email" value={to} onChange={(event) => setTo(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="note">Note</Label>
            <Textarea id="note" value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {result ? (
            <div className="rounded-lg bg-sand p-3 text-sm">
              <p className="font-medium">
                {result.delivery === "STUBBED"
                  ? "Saved as sent. Email is stubbed until SMTP is configured."
                  : result.delivery === "SENT"
                    ? "Email sent."
                    : "The message was logged, but delivery failed."}
              </p>
              {result.error ? <p className="text-red-700">{result.error}</p> : null}
              <a className="mt-2 block break-all text-copper underline" href={result.link}>
                {result.link}
              </a>
            </div>
          ) : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Sending…" : "Send"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
