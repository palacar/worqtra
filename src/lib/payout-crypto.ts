import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function payoutKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required to store payout bank details.");
  return createHash("sha256").update(secret).digest();
}

export function encryptPayoutBank(details: { routingNumber: string; accountNumber: string }) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", payoutKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(details), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptPayoutBank(payload: string) {
  const buffer = Buffer.from(payload, "base64");
  const iv = buffer.subarray(0, 12);
  const tag = buffer.subarray(12, 28);
  const encrypted = buffer.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", payoutKey(), iv);
  decipher.setAuthTag(tag);
  const json = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  return JSON.parse(json) as { routingNumber: string; accountNumber: string };
}

export function maskPayoutAccount(company: {
  payoutBankName?: string | null;
  payoutAccountType?: string | null;
  payoutRoutingLast4?: string | null;
  payoutAccountLast4?: string | null;
}) {
  if (!company.payoutAccountLast4) return null;
  const type = company.payoutAccountType === "SAVINGS" ? "Savings" : "Checking";
  return `${company.payoutBankName || "Bank"} · ${type} · Routing ••••${company.payoutRoutingLast4 || "••••"} · Account ••••${company.payoutAccountLast4}`;
}
