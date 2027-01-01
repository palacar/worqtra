import { captureError } from "@/server/error-monitor";

let hooked = false;

export function hookServerErrors() {
  if (hooked) return;
  hooked = true;
  process.on("unhandledRejection", (reason) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
    void captureError({ message: error.message, stack: error.stack, route: "unhandledRejection" });
  });
  process.on("uncaughtException", (error) => {
    void captureError({ message: error.message, stack: error.stack, route: "uncaughtException" });
  });
}
