import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "../src/lib/db";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { readSession, signSession } from "../src/lib/jwt";
import { POST as forgotPassword } from "../src/app/api/auth/forgot-password/route";
import { POST as resetPassword } from "../src/app/api/auth/reset-password/route";
import { hashResetToken, requestPasswordReset, resetPasswordWithToken } from "../src/server/password-reset";

const tag = `reset-${Date.now()}`;
let userId = "";

before(async () => {
  const user = await prisma.user.create({
    data: {
      name: "Reset User",
      email: `reset@${tag}.test`,
      passwordHash: await hashPassword("old-password"),
      role: "ADMIN",
    },
  });
  userId = user.id;
});

after(async () => {
  await prisma.passwordResetToken.deleteMany({ where: { userId } });
  await prisma.user.deleteMany({ where: { id: userId } });
  await prisma.$disconnect();
});

describe("password reset", () => {
  it("returns 200 for a missing email and does not reveal the miss", async () => {
    const response = await forgotPassword(
      new Request("http://127.0.0.1:43123/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: `missing@${tag}.test` }),
      }),
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as { ok: boolean; notice: string };
    assert.equal(body.ok, true);
    assert.match(body.notice, /If an account exists/);
    assert.equal(await prisma.passwordResetToken.count({ where: { userId } }), 0);
  });

  it("resets a valid token, rejects reuse and expiry, and invalidates the old session", async () => {
    const requested = await requestPasswordReset(`Reset@${tag}.test`, "https://app.worqtra.com");
    assert.equal(requested.sent || requested.ok, true);
    assert.ok(requested.token);
    const stored = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashResetToken(requested.token!) } });
    assert.ok(stored);
    assert.equal(stored?.usedAt, null);

    const before = await prisma.user.findUnique({ where: { id: userId } });
    const oldCookie = await signSession(userId, "ADMIN", before!.sessionEpoch);

    const reset = await resetPassword(
      new Request("http://127.0.0.1:43123/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: requested.token, password: "New-password-1" }),
      }),
    );
    assert.equal(reset.status, 200);
    const updated = await prisma.user.findUnique({ where: { id: userId } });
    assert.equal(await verifyPassword("New-password-1", updated!.passwordHash), true);
    assert.equal(updated!.sessionEpoch, before!.sessionEpoch + 1);
    const session = await readSession(oldCookie);
    assert.notEqual(session?.sessionEpoch, updated!.sessionEpoch);

    const reused = await resetPasswordWithToken(requested.token!, "another-password");
    assert.equal(reused.ok, false);

    const expiredToken = "a".repeat(64);
    await prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash: hashResetToken(expiredToken),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    const expired = await resetPassword(
      new Request("http://127.0.0.1:43123/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: expiredToken, password: "New-password-1" }),
      }),
    );
    assert.equal(expired.status, 400);
  });
});
