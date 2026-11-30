import { randomBytes } from "crypto";

export function publicToken() {
  return randomBytes(24).toString("base64url");
}

export function shortRef(prefix: string) {
  return `${prefix}-${randomBytes(4).toString("hex").toUpperCase()}`;
}