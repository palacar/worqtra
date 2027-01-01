"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { beginTotpAction, confirmTotpAction, signOutAllDevicesAction } from "@/server/actions";

export function AccountSecurity({ totpEnabled, canUseTotp }: { totpEnabled: boolean; canUseTotp: boolean }) {
  const [secret, setSecret] = useState<string | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-line bg-paper p-5">
      <h2 className="font-serif text-2xl">Security</h2>
      <Button type="button" variant="outline" onClick={() => void signOutAllDevicesAction()}>Sign out of all devices</Button>
      {canUseTotp ? (
        <div className="space-y-2 text-sm">
          <p>{totpEnabled ? "Two-factor authentication is on." : "Two-factor authentication is optional."}</p>
          {!totpEnabled ? (
            <Button type="button" variant="outline" onClick={() => void beginTotpAction().then((result) => {
              if (result.ok) {
                setSecret(result.secret);
                setUri(result.uri);
              } else setMessage(result.error);
            })}>Set up authenticator</Button>
          ) : null}
          {secret ? <p className="break-all">Secret: {secret}</p> : null}
          {uri ? <p className="break-all text-stone-600">{uri}</p> : null}
          {secret ? (
            <div className="flex gap-2">
              <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="6-digit code" />
              <Button type="button" onClick={() => void confirmTotpAction(code).then((result) => setMessage(result.ok ? "Two-factor authentication is on." : result.error))}>Confirm</Button>
            </div>
          ) : null}
          {message ? <p>{message}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
