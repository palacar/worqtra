"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteClientAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const COPY = {
  en: {
    title: "Delete client",
    body: "Delete this client? Everything for this client will be lost and can no longer be recovered, including their contacts, properties, requests, quotes, jobs, invoices, visits, notes, and files. Are you sure you want to delete?",
    cancel: "Cancel",
    confirm: "Delete permanently",
  },
  es: {
    title: "Eliminar cliente",
    body: "¿Eliminar este cliente? Se perderá todo lo de este cliente y no se podrá recuperar, incluidos sus contactos, propiedades, solicitudes, cotizaciones, trabajos, facturas, visitas, notas y archivos. ¿Está seguro de que desea eliminarlo?",
    cancel: "Cancelar",
    confirm: "Eliminar permanentemente",
  },
};

export function DeleteClientDialog({
  clientId,
  open,
  onOpenChange,
  spanish = false,
}: {
  clientId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spanish?: boolean;
}) {
  const router = useRouter();
  const copy = spanish ? COPY.es : COPY.en;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    const result = await deleteClientAction(clientId);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onOpenChange(false);
    router.push(`/clients?deleted=${encodeURIComponent(result.name)}`);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-red-700">{copy.title}</DialogTitle>
          <DialogDescription>{copy.body}</DialogDescription>
        </DialogHeader>
        {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {copy.cancel}
          </Button>
          <Button type="button" className="bg-red-700 text-white hover:bg-red-800" disabled={pending} onClick={() => void confirm()}>
            {copy.confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
