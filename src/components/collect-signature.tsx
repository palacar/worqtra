"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SignaturePad } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CollectSignature({
  open,
  onOpenChange,
  title,
  save,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  save: (name: string, signatureData: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [signature, setSignature] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="collect-signer">Printed name</Label>
            <Input id="collect-signer" value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <SignaturePad onChange={setSignature} />
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <Button
            type="button"
            disabled={pending}
            onClick={() => {
              setPending(true);
              void save(name, signature).then((result) => {
                setPending(false);
                if (!result.ok) setError(result.error);
                else {
                  setError(null);
                  onOpenChange(false);
                  router.refresh();
                }
              });
            }}
          >
            {pending ? "Saving…" : "Save signature"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
