import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { passwordProblem } from "../src/lib/password-rules";
import { newTotpSecret, totpCode, verifyTotp } from "../src/lib/totp";
import { backupFilePath } from "../src/server/backups";
import { hitRateLimit } from "../src/server/rate-limit";
import { prisma } from "../src/lib/db";

describe("reliability and security helpers", () => {
  it("requires a stronger password", () => {
    assert.equal(passwordProblem("short"), "Use at least 10 characters.");
    assert.equal(passwordProblem("Longenough1"), null);
  });

  it("verifies a current authenticator code", () => {
    const secret = newTotpSecret();
    assert.equal(verifyTotp(secret, totpCode(secret)), true);
    assert.equal(verifyTotp(secret, "000000"), false);
  });

  it("rejects backup download path traversal", () => {
    assert.equal(backupFilePath("../secret.sql.gz"), null);
    assert.equal(backupFilePath("worqtra-daily-2027-01-01.sql.gz")?.endsWith("worqtra-daily-2027-01-01.sql.gz"), true);
  });

  it("locks a login key after repeated failures", async () => {
    const key = `test-lock-${Date.now()}`;
    for (let i = 0; i < 3; i += 1) await hitRateLimit(key, 3, 60_000, 60_000);
    await assert.rejects(() => hitRateLimit(key, 3, 60_000, 60_000));
    await prisma.rateLimitBucket.deleteMany({ where: { key } });
  });
});
