"use client";

import { useEffect } from "react";

export function ErrorReporter() {
  useEffect(() => {
    function send(message: string, stack?: string) {
      void fetch("/api/errors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, stack, route: window.location.pathname }),
      }).catch(() => undefined);
    }
    function onError(event: ErrorEvent) {
      send(event.message || "Client error", event.error?.stack);
    }
    function onRejection(event: PromiseRejectionEvent) {
      const reason = event.reason;
      send(reason instanceof Error ? reason.message : "Unhandled rejection", reason instanceof Error ? reason.stack : undefined);
    }
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
