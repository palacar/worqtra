"use client";

import { useRouter } from "next/navigation";

export function ClickableRow({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  const router = useRouter();
  return (
    <tr
      className={`cursor-pointer border-t border-line hover:bg-sand ${className}`}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("a,button,[role='menu'],[role='menuitem']")) return;
        router.push(href);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") router.push(href);
      }}
      tabIndex={0}
    >
      {children}
    </tr>
  );
}
