"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { replyToQuoteAction } from "@/server/actions";

export function QuoteThread({
  estimateId,
  messages,
}: {
  estimateId: string;
  messages: { id: string; authorRole: string; authorName: string; body: string; createdAt: string }[];
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-4">
      <h2 className="font-serif text-xl">Client messages</h2>
      <ul className="mt-3 space-y-3">
        {messages.map((message) => (
          <li key={message.id} className={`rounded-lg px-3 py-2 text-sm ${message.authorRole === "CLIENT" ? "bg-[#f8fafc]" : "bg-copper-soft"}`}>
            <p className="text-xs font-medium text-[#64748b]">
              {message.authorName} · {message.authorRole === "CLIENT" ? "Client" : "Office"}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-[#0f172a]">{message.body}</p>
          </li>
        ))}
        {messages.length === 0 ? <li className="text-sm text-[#64748b]">No messages yet.</li> : null}
      </ul>
      <form
        className="mt-3 space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          setPending(true);
          void replyToQuoteAction(estimateId, body).then((result) => {
            setPending(false);
            if (!result.ok) setError(result.error);
            else {
              setBody("");
              setError(null);
              router.refresh();
            }
          });
        }}
      >
        <Textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="Reply to the client" />
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Reply"}
        </Button>
      </form>
    </section>
  );
}
