import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "../src/lib/db";
import { hashPortalToken } from "../src/lib/portal-session";
import {
  PORTAL_LOGIN_NOTICE,
  clientFromPortalSession,
  consumePortalMagicLink,
  requestPortalMagicLink,
} from "../src/server/portal-auth";
import { getPortalDashboard } from "../src/server/portal";

const tag = `magic-${Date.now()}`;
const companyIds: string[] = [];
let clientId = "";
let portalToken = "";
const email = `casey@${tag}.test`;

before(async () => {
  const company = await prisma.company.create({
    data: { name: `Magic ${tag}`, slug: `magic-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  const client = await prisma.client.create({
    data: { companyId: company.id, name: "Casey Client", email: email.toUpperCase(), portalToken: `pt_${tag}_casey_portal_token` },
  });
  clientId = client.id;
  portalToken = client.portalToken;
});

after(async () => {
  await prisma.portalSession.deleteMany({ where: { client: { companyId: { in: companyIds } } } });
  await prisma.portalMagicLink.deleteMany({ where: { client: { companyId: { in: companyIds } } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("client portal magic link", () => {
  it("creates a hashed magic link for a saved client email", async () => {
    const result = await requestPortalMagicLink(email, "https://worqtra.example");
    assert.equal(result.created, 1);
    assert.equal(result.tokens.length, 1);
    assert.equal(result.notice, PORTAL_LOGIN_NOTICE);
    const stored = await prisma.portalMagicLink.findFirst({ where: { clientId } });
    assert.ok(stored);
    assert.equal(stored.tokenHash, hashPortalToken(result.tokens[0]!));
    assert.notEqual(stored.tokenHash, result.tokens[0]);
    assert.ok(stored.expiresAt.getTime() > Date.now() + 23 * 60 * 60 * 1000);
    assert.ok(stored.expiresAt.getTime() <= Date.now() + 24 * 60 * 60 * 1000 + 5000);
  });

  it("rejects an unknown email without creating a link or revealing the miss", async () => {
    const before = await prisma.portalMagicLink.count();
    const result = await requestPortalMagicLink(`nobody@${tag}.test`, "https://worqtra.example");
    const afterCount = await prisma.portalMagicLink.count();
    assert.equal(result.created, 0);
    assert.equal(result.tokens.length, 0);
    assert.equal(result.notice, PORTAL_LOGIN_NOTICE);
    assert.equal(afterCount, before);
    assert.doesNotMatch(result.notice, /nobody|not found|unknown|no client/i);
  });

  it("authenticates a client from the magic link and opens only their portal", async () => {
    const requested = await requestPortalMagicLink(email, "https://worqtra.example");
    const consumed = await consumePortalMagicLink(requested.tokens[0]!);
    assert.ok(consumed);
    assert.equal(consumed.portalToken, portalToken);
    assert.equal(consumed.clientId, clientId);
    const sessionClient = await clientFromPortalSession(consumed.sessionToken);
    assert.equal(sessionClient?.id, clientId);
    const dash = await getPortalDashboard(consumed.portalToken);
    assert.equal(dash?.client.id, clientId);
    assert.equal(await consumePortalMagicLink(requested.tokens[0]!), null);
    assert.equal(await consumePortalMagicLink("not-a-real-token"), null);
  });
});
