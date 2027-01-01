"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function SendDialog({
  kind,
  id,
  number,
  clientName,
  defaultTo,
  recipients = [],
  defaultSubject,
  defaultMessage,
  open,
  onOpenChange,
  showTrigger = true,
}: {
  kind: "estimate" | "invoice";
  id: string;
  number: string;
  clientName: string;
  defaultTo: string;
  recipients?: { email: string; label: string; primary: boolean }[];
  defaultSubject: string;
  defaultMessage: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showTrigger?: boolean;
}) {
  const router = useRouter();
  const noun = kind === "estimate" ? "quote" : "invoice";
  const [internalOpen, setInternalOpen] = useState(false);
  const dialogOpen = open ?? internalOpen;
  const setDialogOpen = onOpenChange ?? setInternalOpen;
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<string[]>(() => {
    const primary = recipients.filter((item) => item.primary).map((item) => item.email);
    return primary.length ? primary : defaultTo ? [defaultTo] : [];
  });
  const [subject, setSubject] = useState(defaultSubject);
  const [message, setMessage] = useState(defaultMessage);
  const [sendCopy, setSendCopy] = useState(false);
  const [attachPdf, setAttachPdf] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ link: string; delivery: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!dialogOpen) return;
    setTo("");
    const primary = recipients.filter((item) => item.primary).map((item) => item.email);
    setSelected(primary.length ? primary : defaultTo ? [defaultTo] : []);
    setSubject(defaultSubject);
    setMessage(defaultMessage);
  }, [defaultMessage, defaultSubject, defaultTo, dialogOpen, recipients]);
  const pdfName = `${noun}_${number}.pdf`;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const body = new FormData();
    const chosen = [...new Set([...selected, ...to.split(/[,\s]+/).map((item) => item.trim()).filter(Boolean)])];
    if (chosen.length === 0) {
      setPending(false);
      setError("Choose at least one recipient.");
      return;
    }
    body.set("to", chosen.join(", "));
    body.set("subject", subject);
    body.set("message", message);
    body.set("sendCopy", sendCopy ? "true" : "false");
    body.set("attachPdf", attachPdf ? "true" : "false");
    for (const file of files) body.append("files", file);
    const response = await fetch(`/api/${kind === "estimate" ? "estimates" : "invoices"}/${id}/send`, {
      method: "POST",
      body,
    });
    const payload = (await response.json()) as { ok?: boolean; error?: string; link?: string; delivery?: string };
    setPending(false);
    if (!response.ok || !payload.ok || !payload.link) {
      setError(payload.error || "The email could not be sent.");
      return;
    }
    setResult({ link: payload.link, delivery: payload.delivery || "SENT" });
    router.refresh();
  }

  return (
    <>
      {showTrigger ? (
        <Button type="button" onClick={() => setDialogOpen(true)}>
          Send Email
        </Button>
      ) : null}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Email {noun} #{number} to {clientName}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={onSubmit} className="grid gap-5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
            <div className="space-y-3">
              <div>
                <Label>Recipients</Label>
                <div className="mt-1 space-y-2 rounded-lg border border-line p-3">
                  {(recipients.length ? recipients : defaultTo ? [{ email: defaultTo, label: clientName, primary: true }] : []).map((item) => (
                    <label key={item.email} className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={selected.includes(item.email)}
                        onChange={(event) =>
                          setSelected((current) =>
                            event.target.checked ? [...current, item.email] : current.filter((email) => email !== item.email),
                          )
                        }
                      />
                      <span>
                        {item.label}
                        <span className="block text-xs text-stone-500">{item.email}{item.primary ? " · Primary" : ""}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <Label htmlFor={`${id}-to`} className="mt-2 block">Additional emails</Label>
                <Input id={`${id}-to`} value={to} onChange={(event) => setTo(event.target.value)} placeholder="Optional extra emails" />
              </div>
              <div>
                <Label htmlFor={`${id}-subject`}>Subject</Label>
                <Input id={`${id}-subject`} value={subject} onChange={(event) => setSubject(event.target.value)} required />
              </div>
              <div>
                <Label htmlFor={`${id}-message`}>Message</Label>
                <Textarea id={`${id}-message`} className="min-h-40" value={message} onChange={(event) => setMessage(event.target.value)} required />
                <p className="mt-1 text-xs text-[#64748b]">Your client will see a button to view this {noun} in their Client Portal.</p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={sendCopy} onChange={(event) => setSendCopy(event.target.checked)} />
                Send me a copy
              </label>
            </div>
            <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <h3 className="font-medium text-[#0f172a]">Attachments</h3>
              <label className="flex items-start gap-2 text-sm">
                <input className="mt-1" type="checkbox" checked={attachPdf} onChange={(event) => setAttachPdf(event.target.checked)} />
                <span>{pdfName}</span>
              </label>
              <div>
                <Label htmlFor={`${id}-files`}>Select files to upload</Label>
                <Input
                  id={`${id}-files`}
                  type="file"
                  multiple
                  onChange={(event) => setFiles([...(event.target.files ?? [])])}
                />
                <p className="mt-1 text-xs text-[#64748b]">Up to 10 MB total, including the PDF.</p>
                {files.length > 0 ? <p className="mt-1 text-xs text-[#64748b]">{files.map((file) => file.name).join(", ")}</p> : null}
              </div>
            </div>
            {error ? <p className="text-sm text-red-700 md:col-span-2">{error}</p> : null}
            {result ? (
              <div className="rounded-lg border border-[#e2e8f0] bg-white p-3 text-sm md:col-span-2">
                <p className="font-medium">
                  {result.delivery === "STUBBED"
                    ? "Marked sent. Email is in demo mode until SMTP is configured."
                    : result.delivery === "SENT"
                      ? "Email sent."
                      : "The send was recorded, but delivery failed."}
                </p>
                <a className="mt-2 block break-all text-copper underline" href={result.link}>
                  {result.link}
                </a>
                {kind === "estimate" ? (
                  <button
                    type="button"
                    className="mt-2 text-sm text-copper"
                    onClick={() => {
                      void (async () => {
                        try {
                          await navigator.clipboard.writeText(result.link);
                        } catch {
                          const area = document.createElement("textarea");
                          area.value = result.link;
                          document.body.appendChild(area);
                          area.select();
                          document.execCommand("copy");
                          area.remove();
                        }
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 2000);
                      })();
                    }}
                  >
                    {copied ? "Link copied" : "Copy link"}
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className="flex justify-end gap-2 md:col-span-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-[#1f6b4a] hover:bg-[#18563b]" disabled={pending}>
                {pending ? "Sending…" : "Send Email"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
