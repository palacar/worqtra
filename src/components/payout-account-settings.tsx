"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PayoutAccountSettings({
  account,
}: {
  account: {
    masked: string | null;
    ready: boolean;
  };
}) {
  const [editing, setEditing] = useState(!account.ready);
  const [error, setError] = useState<string | null>(null);

  async function save(form: HTMLFormElement) {
    setError(null);
    const data = new FormData(form);
    const response = await fetch("/api/settings/payout-account", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        accountHolder: String(data.get("accountHolder") ?? ""),
        bankName: String(data.get("bankName") ?? ""),
        accountType: String(data.get("accountType") ?? ""),
        routingNumber: String(data.get("routingNumber") ?? ""),
        accountNumber: String(data.get("accountNumber") ?? ""),
      }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    if (!body.ok) setError(body.error ?? "The payout account could not be saved.");
    else window.location.reload();
  }

  return (
    <div className="mt-5 space-y-3 border-t border-line pt-4">
      <h3 className="font-serif text-xl">Direct Deposit (ACH) Payout Account</h3>
      {account.ready && !editing ? (
        <div className="space-y-2">
          <p className="text-sm">{account.masked}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setEditing(true)}>
              Replace account
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void fetch("/api/settings/payout-account", { method: "DELETE" }).then(() => window.location.reload());
              }}
            >
              Clear account
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save(event.currentTarget);
          }}
        >
          <div>
            <Label htmlFor="accountHolder">Account holder name</Label>
            <Input id="accountHolder" name="accountHolder" required />
          </div>
          <div>
            <Label htmlFor="bankName">Bank name</Label>
            <Input id="bankName" name="bankName" required />
          </div>
          <div>
            <Label htmlFor="accountType">Account type</Label>
            <select id="accountType" name="accountType" className="h-10 w-full rounded-lg border border-line px-3 text-sm" defaultValue="CHECKING">
              <option value="CHECKING">Checking</option>
              <option value="SAVINGS">Savings</option>
            </select>
          </div>
          <div>
            <Label htmlFor="routingNumber">Routing number</Label>
            <Input id="routingNumber" name="routingNumber" inputMode="numeric" required />
          </div>
          <div>
            <Label htmlFor="accountNumber">Account number</Label>
            <Input id="accountNumber" name="accountNumber" inputMode="numeric" required />
          </div>
          <Button>Save payout account</Button>
        </form>
      )}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
