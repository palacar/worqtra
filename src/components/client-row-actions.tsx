"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { archiveClientAction } from "@/server/actions";
import { DeleteClientDialog } from "@/components/delete-client-dialog";

export function ClientRowActions({
  clientId,
  archived,
  canDelete,
  spanish = false,
}: {
  clientId: string;
  archived: boolean;
  canDelete: boolean;
  spanish?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  return (
    <div className="relative flex justify-end">
      <button type="button" className="rounded-md px-2 py-1 text-sm hover:bg-sand" aria-label="Client actions" onClick={() => setOpen((value) => !value)}>
        ···
      </button>
      {open ? (
        <div className="absolute right-0 z-10 mt-8 w-44 rounded-xl border border-line bg-paper p-2 text-sm shadow-sm">
          <button
            type="button"
            className="block w-full rounded-lg px-2 py-1 text-left hover:bg-sand"
            onClick={() => {
              void archiveClientAction(clientId, !archived).then(() => router.refresh());
              setOpen(false);
            }}
          >
            {archived ? "Restore" : "Archive"}
          </button>
          {canDelete ? (
            <button
              type="button"
              className="block w-full rounded-lg px-2 py-1 text-left text-red-700 hover:bg-sand"
              onClick={() => {
                setOpen(false);
                setConfirmOpen(true);
              }}
            >
              Delete client
            </button>
          ) : null}
        </div>
      ) : null}
      {canDelete ? <DeleteClientDialog clientId={clientId} open={confirmOpen} onOpenChange={setConfirmOpen} spanish={spanish} /> : null}
    </div>
  );
}
