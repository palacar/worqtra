"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { MoreHorizontal } from "lucide-react";

export type MoreMenuItem = {
  label: string;
  icon: LucideIcon;
  href?: string;
  external?: boolean;
  tone?: "default" | "danger" | "moss" | "copper";
  confirm?: string;
  dividerBefore?: boolean;
  children?: { label: string; onSelect: () => Promise<{ ok: true; id?: string } | { ok: false; error: string }> }[];
  run?: () => Promise<{ ok: true; id?: string; message?: string } | { ok: false; error: string }>;
  onPick?: () => void;
  hrefPrefix?: string;
};

const TONE = {
  default: "text-[#0f172a]",
  danger: "text-red-700",
  moss: "text-moss",
  copper: "text-copper",
};

export function MoreMenu({ items }: { items: MoreMenuItem[] }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [submenu, setSubmenu] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onPointer(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  async function activate(item: MoreMenuItem, run = item.run) {
    if (item.confirm && !window.confirm(item.confirm)) return;
    if (item.href) {
      if (item.external) window.open(item.href, "_blank", "noopener,noreferrer");
      else router.push(item.href);
      setOpen(false);
      return;
    }
    if (!run) return;
    setPending(true);
    let result: { ok: true; id?: string; message?: string } | { ok: false; error: string };
    try {
      result = await run();
    } catch {
      setPending(false);
      setError("That action could not be completed.");
      return;
    }
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setOpen(false);
    if (result.message) {
      setNotice(result.message);
      window.setTimeout(() => setNotice(null), 2000);
    }
    if (result.id && item.hrefPrefix) router.push(`${item.hrefPrefix}${result.id}`);
    else router.refresh();
  }

  return (
    <div ref={rootRef} className="relative no-print">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More actions"
        className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm font-medium text-[#0f172a] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-[#f8fafc]"
        onClick={() => setOpen((value) => !value)}
      >
        <MoreHorizontal className="h-4 w-4" />
        More
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-xl border border-[#e2e8f0] bg-white py-1 shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12),0_4px_10px_-4px_rgba(15,23,42,0.06)]"
        >
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label}>
                {item.dividerBefore ? <div className="my-1 border-t border-[#e2e8f0]" /> : null}
                <button
                  type="button"
                  role="menuitem"
                  disabled={pending}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[#f8fafc] ${TONE[item.tone ?? "default"]}`}
                  onClick={() => {
                    if (item.children) {
                      setSubmenu((current) => (current === item.label ? null : item.label));
                      return;
                    }
                    if (item.onPick) {
                      setOpen(false);
                      item.onPick();
                      return;
                    }
                    void activate(item);
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </button>
                {item.children && submenu === item.label
                  ? item.children.map((child) => (
                      <button
                        key={child.label}
                        type="button"
                        role="menuitem"
                        disabled={pending}
                        className="block w-full px-9 py-2 text-left text-sm text-[#0f172a] hover:bg-[#f8fafc]"
                        onClick={() => void activate(item, child.onSelect)}
                      >
                        {child.label}
                      </button>
                    ))
                  : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {error ? <p className="mt-2 max-w-xs text-xs text-red-700">{error}</p> : null}
      {notice ? <p className="mt-2 max-w-xs text-xs text-moss">{notice}</p> : null}
    </div>
  );
}
