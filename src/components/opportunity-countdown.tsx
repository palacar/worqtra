"use client";

import { useEffect, useState } from "react";

export function OpportunityCountdown({ expiresAt }: { expiresAt: string }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    function tick() {
      const remaining = new Date(expiresAt).getTime() - Date.now();
      if (remaining <= 0) {
        setLabel("Expired");
        return;
      }
      const minutes = Math.floor(remaining / 60000);
      const seconds = Math.floor((remaining % 60000) / 1000);
      setLabel(`${minutes}m ${seconds.toString().padStart(2, "0")}s left`);
    }
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);
  return <span className="text-sm font-medium text-copper">{label}</span>;
}
