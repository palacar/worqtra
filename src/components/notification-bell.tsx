"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";

export function NotificationBell({ label = "Notifications" }: { label?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      const response = await fetch("/api/notifications");
      if (!response.ok) return;
      const body = (await response.json()) as { unread?: number };
      if (active) setCount(body.unread ?? 0);
    }
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);
  return (
    <Link href="/notifications" aria-label={label} className="relative rounded-md p-2 hover:bg-white">
      <Bell className="h-5 w-5" />
      {count > 0 ? (
        <span className="absolute right-0 top-0 rounded-full bg-copper px-1.5 text-[10px] font-semibold text-white">{count}</span>
      ) : null}
    </Link>
  );
}
