"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function OpportunityThread({
  id,
  messages,
}: {
  id: string;
  messages: { id: string; senderRole: string; body: string; createdAt: string; senderName: string }[];
}) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Messages</h2>
      <ul className="space-y-2">
        {messages.length === 0 ? <li className="text-sm text-stone-500">No messages yet.</li> : null}
        {messages.map((message) => (
          <li key={message.id} className="rounded-xl border border-line bg-white p-3 text-sm">
            <p className="text-xs text-stone-500">
              {message.senderRole === "MASTER" ? "Worqtra" : message.senderName} · {new Date(message.createdAt).toLocaleString("en-US", { timeZone: "America/Chicago" })}
            </p>
            <p className="mt-1 whitespace-pre-wrap">{message.body}</p>
          </li>
        ))}
      </ul>
      <Textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write a reply" />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button
        type="button"
        onClick={() => {
          void fetch(`/api/opportunities/${id}/messages`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ body }),
          }).then(async (response) => {
            const result = (await response.json()) as { ok?: boolean; error?: string };
            if (!result.ok) setError(result.error ?? "The message could not be sent.");
            else window.location.reload();
          });
        }}
      >
        Send message
      </Button>
    </div>
  );
}
