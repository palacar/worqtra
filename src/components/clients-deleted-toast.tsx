"use client";

import { useEffect, useState } from "react";

export function ClientsDeletedToast({ name, spanish = false }: { name: string; spanish?: boolean }) {
  const [visible, setVisible] = useState(Boolean(name));
  useEffect(() => {
    if (!name) return;
    const timer = window.setTimeout(() => setVisible(false), 4000);
    return () => window.clearTimeout(timer);
  }, [name]);
  if (!visible || !name) return null;
  return (
    <p className="mb-4 rounded-lg bg-ink px-3 py-2 text-sm text-white" role="status">
      {spanish ? `${name} se eliminó de forma permanente.` : `${name} was permanently deleted.`}
    </p>
  );
}
