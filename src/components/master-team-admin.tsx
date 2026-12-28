"use client";

import { useState } from "react";
import { MasterPermissionToggles, defaultMasterPermissionState } from "@/components/master-permission-toggles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MasterPermissions } from "@/lib/master-permissions";

export function MasterTeamForm() {
  const [error, setError] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<MasterPermissions>(defaultMasterPermissionState);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setError(null);
        void fetch("/api/master/team", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: String(data.get("name") ?? ""),
            email: String(data.get("email") ?? ""),
            masterPermissions: permissions,
          }),
        }).then(async (response) => {
          const body = (await response.json()) as { ok?: boolean; error?: string };
          if (!body.ok) setError(body.error ?? "The Master Admin could not be added.");
          else window.location.reload();
        });
      }}
    >
      <div>
        <Label htmlFor="name">Full name</Label>
        <Input id="name" name="name" required />
      </div>
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" required />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Permissions</p>
        <MasterPermissionToggles value={permissions} onChange={setPermissions} />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button>Add Master Admin</Button>
    </form>
  );
}

export function MasterTeamActions({
  userId,
  active,
  self,
  owner,
  permissions,
}: {
  userId: string;
  active: boolean;
  self: boolean;
  owner: boolean;
  permissions: MasterPermissions;
}) {
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(permissions);

  async function post(body: unknown) {
    setError(null);
    const response = await fetch(`/api/master/team/${userId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = (await response.json()) as { ok?: boolean; error?: string };
    if (!result.ok) setError(result.error ?? "That action could not be completed.");
    else window.location.reload();
  }

  async function remove() {
    setError(null);
    const response = await fetch(`/api/master/team/${userId}`, { method: "DELETE" });
    const result = (await response.json()) as { ok?: boolean; error?: string };
    if (!result.ok) setError(result.error ?? "That Master Admin could not be removed.");
    else window.location.reload();
  }

  if (owner) {
    return <p className="text-xs text-stone-500">Owner account is locked.</p>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {active ? (
          <Button type="button" size="sm" variant="outline" onClick={() => void post({ action: "resend" })}>
            Resend invite / password link
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="outline" onClick={() => setEditing((value) => !value)}>
          Edit permissions
        </Button>
        {self ? null : active ? (
          <Button type="button" size="sm" variant="outline" onClick={() => void post({ active: false })}>
            Deactivate
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => void post({ active: true })}>
            Reactivate
          </Button>
        )}
        {self ? null : (
          <Button type="button" size="sm" variant="destructive" onClick={() => void remove()}>
            Remove
          </Button>
        )}
      </div>
      {editing ? (
        <div className="rounded-xl border border-line p-3">
          <MasterPermissionToggles value={draft} onChange={setDraft} />
          <Button className="mt-3" type="button" size="sm" onClick={() => void post({ action: "permissions", masterPermissions: draft })}>
            Save permissions
          </Button>
        </div>
      ) : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
