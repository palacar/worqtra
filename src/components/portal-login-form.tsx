"use client";

import { useState } from "react";
import { requestPortalLoginAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PortalLoginForm() {
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setPending(true);
        void requestPortalLoginAction(email).then((result) => {
          setPending(false);
          setNotice(result.notice);
          setDemo(result.demo);
        });
      }}
    >
      <div>
        <Label htmlFor="portal-email">Email</Label>
        <Input
          id="portal-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
      {notice ? <p className="text-sm text-[#0f172a]">{notice}</p> : null}
      {demo ? (
        <p className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm text-[#64748b]">
          Email is not configured on this server, so the sign-in link was written to the server log. Your contractor can also send the client portal link from the client or quote page.
        </p>
      ) : null}
    </form>
  );
}
