"use client";

import { useState } from "react";
import { deleteCompanyAction, openWorkspaceAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function MasterCompanyActions({
  companyId,
  companyName,
  canSupport = true,
}: {
  companyId: string;
  companyName: string;
  canSupport?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function openWorkspace() {
    setPending(true);
    setError(null);
    const result = await openWorkspaceAction(companyId);
    setPending(false);
    if (result && !result.ok) setError(result.error);
  }

  async function deleteCompany() {
    setPending(true);
    setError(null);
    const result = await deleteCompanyAction(companyId, confirmName);
    setPending(false);
    if (result && !result.ok) setError(result.error);
  }

  return (
    <div className="space-y-4">
      {canSupport ? (
        <div className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="font-serif text-2xl">Support Mode</h2>
          <p className="mt-2 text-sm text-stone-600">Open this company workspace with admin access to help with edits or troubleshooting.</p>
          <Button className="mt-3" disabled={pending} onClick={() => void openWorkspace()}>
            Open Workspace
          </Button>
        </div>
      ) : null}
      <div className="rounded-2xl border border-red-200 bg-paper p-5">
        <h2 className="font-serif text-2xl">Delete Company</h2>
        <p className="mt-2 text-sm text-stone-600">This permanently removes the company, its records, and its uploaded files.</p>
        <Button className="mt-3" variant="destructive" disabled={pending} onClick={() => setOpen(true)}>
          Delete Company
        </Button>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {companyName}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-stone-600">Type the company name to confirm. This cannot be undone.</p>
          <div className="mt-3">
            <Label htmlFor="confirm-company">Company name</Label>
            <Input id="confirm-company" value={confirmName} onChange={(event) => setConfirmName(event.target.value)} />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={pending || confirmName.trim() !== companyName} onClick={() => void deleteCompany()}>
              Delete Company
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
