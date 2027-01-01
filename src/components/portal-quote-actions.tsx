"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SignaturePad } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { declinePortalQuoteAction, portalQuoteMessageAction, signPortalQuoteAction } from "@/server/actions";

export function PortalQuoteActions({
  token,
  estimateId,
  open,
  expired,
  requireSignature,
  canRequestChanges,
}: {
  token: string;
  estimateId: string;
  open: boolean;
  expired: boolean;
  requireSignature: boolean;
  canRequestChanges: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [signature, setSignature] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeText, setChangeText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(task: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setPending(true);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setError(null);
    setMessage("");
    router.refresh();
    return true;
  }

  return (
    <div className="space-y-6">
      {open && !expired ? (
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h2 className="font-serif text-2xl text-[#0f172a]">{requireSignature ? "Sign and approve" : "Approve"}</h2>
          <div className="mt-3 space-y-3">
            <div>
              <Label htmlFor="signer-name">Printed name</Label>
              <Input id="signer-name" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            {requireSignature ? <SignaturePad onChange={setSignature} /> : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={pending}
                onClick={() => void run(() => signPortalQuoteAction(token, estimateId, name, signature))}
              >
                {requireSignature ? "Sign & Approve" : "Approve"}
              </Button>
              {canRequestChanges ? (
                <Button type="button" variant="outline" disabled={pending} onClick={() => setChangeOpen(true)}>
                  Request changes
                </Button>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
      {changeOpen ? (
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <h2 className="font-serif text-2xl">Request changes</h2>
          <p className="mt-1 text-sm text-[#64748b]">Tell the company what you want changed on this quote.</p>
          <Textarea className="mt-3" value={changeText} onChange={(event) => setChangeText(event.target.value)} />
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              disabled={pending}
              onClick={() =>
                void run(() => portalQuoteMessageAction(token, estimateId, changeText, true)).then((ok) => {
                  if (ok) {
                    setChangeOpen(false);
                    setChangeText("");
                  }
                })
              }
            >
              Send change request
            </Button>
            <Button type="button" variant="outline" onClick={() => setChangeOpen(false)}>
              Cancel
            </Button>
          </div>
        </section>
      ) : null}
      {expired ? <p className="text-sm text-amber-900">This quote has expired. Message the company for an updated one.</p> : null}
      {open ? (
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <h2 className="font-serif text-2xl">Decline</h2>
          <div className="mt-3 space-y-3">
            <Label htmlFor="decline-reason">Reason (optional)</Label>
            <Textarea id="decline-reason" value={reason} onChange={(event) => setReason(event.target.value)} />
            <Button type="button" variant="outline" disabled={pending} onClick={() => void run(() => declinePortalQuoteAction(token, estimateId, reason))}>
              Decline
            </Button>
          </div>
        </section>
      ) : null}
      <section className="rounded-xl border border-[#e2e8f0] bg-white p-4">
        <h2 className="font-serif text-2xl">Message the company</h2>
        <div className="mt-3 space-y-3">
          <Textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask a question about this quote." />
          <Button type="button" variant="outline" disabled={pending} onClick={() => void run(() => portalQuoteMessageAction(token, estimateId, message, false))}>
            Send message
          </Button>
        </div>
      </section>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
