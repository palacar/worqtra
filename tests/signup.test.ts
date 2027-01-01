import "dotenv/config";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { parseSignupPlan, signupQuote } from "../src/lib/signup-quote";
import { createPromoCode } from "../src/server/promos";
import { quoteSignup, startSignup } from "../src/server/signup";

const tag = `signup-${Date.now()}`;
const companyIds: string[] = [];
const promoIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let master: Viewer;
const originalStripe = {
  secret: process.env.STRIPE_SECRET_KEY,
  starter: process.env.STRIPE_PRICE_STARTER,
  growth: process.env.STRIPE_PRICE_GROWTH,
  business: process.env.STRIPE_PRICE_BUSINESS,
};

before(async () => {
  const passwordHash = await hash("signup-test", 4);
  await prisma.user.create({
    data: { id: `${tag}-master`, name: "Master", email: `master@${tag}.test`, passwordHash, role: "MASTER" },
  });
  master = viewer(`${tag}-master`, "MASTER", null, "Master");
});

after(async () => {
  process.env.STRIPE_SECRET_KEY = originalStripe.secret;
  process.env.STRIPE_PRICE_STARTER = originalStripe.starter;
  process.env.STRIPE_PRICE_GROWTH = originalStripe.growth;
  process.env.STRIPE_PRICE_BUSINESS = originalStripe.business;
  await prisma.promoRedemption.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.billingEvent.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId: { in: companyIds } }, { id: `${tag}-master` }] } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.promoCode.deleteMany({ where: { id: { in: promoIds } } });
  await prisma.$disconnect();
});

describe("self-serve signup", () => {
  it("preselects Growth and Business from the plan query and defaults to Starter", async () => {
    assert.equal(parseSignupPlan("GROWTH"), "GROWTH");
    assert.equal(parseSignupPlan("business"), "BUSINESS");
    assert.equal(parseSignupPlan("nope"), "STARTER");
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify signup.");
    const growth = await fetch("http://127.0.0.1:43123/signup?plan=GROWTH");
    const growthHtml = await growth.text();
    assert.match(growthHtml, /data-plan="GROWTH"[^>]*aria-pressed="true"/);
    const business = await fetch("http://127.0.0.1:43123/signup?plan=BUSINESS");
    assert.match(await business.text(), /data-plan="BUSINESS"[^>]*aria-pressed="true"/);
    const starterSelected = await fetch("http://127.0.0.1:43123/signup");
    assert.match(await starterSelected.text(), /data-plan="STARTER"[^>]*aria-pressed="true"/);
    const starter = await fetch("http://127.0.0.1:43123/signup");
    const starterHtml = await starter.text();
    assert.match(starterHtml, /\$49\.99/);
    assert.match(starterHtml, /\$89\.99/);
    assert.match(starterHtml, /\$124\.99/);
    assert.match(starterHtml, /Clients never count as users/);
  });

  it("validates coupons and calculates due today", async () => {
    const forever = await createPromoCode(master, { code: `FREE${tag}`, percentOff: 100, durationType: "FOREVER" });
    const partial = await createPromoCode(master, { code: `SAVE${tag}`, percentOff: 25, durationType: "FOREVER" });
    promoIds.push(forever.id, partial.id);

    const free = await quoteSignup("STARTER", forever.code);
    assert.equal(free.dueTodayCents, 0);
    assert.equal(free.recurringCents, 0);
    const discounted = signupQuote("STARTER", partial);
    assert.equal(discounted.dueTodayCents, 3749);
    assert.equal(discounted.discountCents, 1250);

    const applied = await fetch(`http://127.0.0.1:43123/api/signup?plan=STARTER&code=${forever.code}`);
    const appliedBody = (await applied.json()) as { ok: boolean; dueTodayCents: number };
    assert.equal(appliedBody.ok, true);
    assert.equal(appliedBody.dueTodayCents, 0);

    const invalid = await fetch("http://127.0.0.1:43123/api/signup?plan=STARTER&code=NOPE");
    assert.equal(invalid.status, 400);

    const locked = await createPromoCode(master, {
      code: `GROW${tag}`,
      discountType: "PERCENT",
      percentOff: 50,
      appliesToPlan: "GROWTH",
      durationType: "REPEATING",
      durationMonths: 12,
    });
    promoIds.push(locked.id);
    const switched = await fetch(`http://127.0.0.1:43123/api/signup?plan=STARTER&code=${locked.code}`);
    const switchedBody = (await switched.json()) as { ok: boolean; plan: string; appliesToPlan: string; dueTodayCents: number; promoMonths: number; afterPromoCents: number };
    assert.equal(switchedBody.ok, true);
    assert.equal(switchedBody.plan, "GROWTH");
    assert.equal(switchedBody.appliesToPlan, "GROWTH");
    assert.equal(switchedBody.dueTodayCents, 4500);
    assert.equal(switchedBody.promoMonths, 12);
    assert.equal(switchedBody.afterPromoCents, 8999);
    const link = await fetch(`http://127.0.0.1:43123/signup?promo=${locked.code}`);
    assert.match(await link.text(), /Create a workspace/);
  });

  it("creates a $0 promo workspace without a card even when Stripe is unset", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PRICE_STARTER;
    const promo = await createPromoCode(master, { code: `ZERO${tag}`, percentOff: 100, durationType: "FIRST_MONTH" });
    promoIds.push(promo.id);
    const started = await startSignup(
      {
        name: `Zero ${tag}`,
        plan: "STARTER",
        adminName: "Zed",
        adminEmail: `zed@${tag}.test`,
        adminPassword: "Signup-test-1",
        acceptedLegal: true,
        promoCode: promo.code,
      },
      "http://127.0.0.1:43123",
    );
    companyIds.push(started.company.id);
    assert.equal(started.checkoutUrl, null);
    assert.equal(started.dueTodayCents, 0);
    const company = await prisma.company.findUnique({ where: { id: started.company.id } });
    assert.equal(company?.subscriptionStatus, "ACTIVE");
    assert.equal(company?.promoPercentOff, 100);
    const redemption = await prisma.promoRedemption.findFirst({ where: { companyId: started.company.id } });
    assert.ok(redemption);

    const response = await fetch("http://127.0.0.1:43123/api/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: `Zero Api ${tag}`,
        plan: "GROWTH",
        adminName: "Api",
        adminEmail: `api@${tag}.test`,
        adminPassword: "Signup-test-1",
        acceptedLegal: true,
        promoCode: promo.code,
      }),
    });
    const body = (await response.json()) as { ok: boolean; redirect?: string };
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.redirect, "/dashboard");
    const cookie = (response.headers.get("set-cookie") ?? "").split(";")[0];
    assert.match(cookie, /worqtra_session=/);
    const created = await prisma.user.findUnique({ where: { email: `api@${tag}.test` } });
    assert.ok(created?.companyId);
    companyIds.push(created!.companyId!);
    const dash = await fetch("http://127.0.0.1:43123/dashboard", { headers: { cookie } });
    assert.equal(dash.status, 200);
  });

  it("handles paid signup without crashing when Stripe is unset or configured", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PRICE_STARTER;
    const unpaid = await fetch("http://127.0.0.1:43123/api/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: `Paid ${tag}`,
        plan: "STARTER",
        adminName: "Pat",
        adminEmail: `pat@${tag}.test`,
        adminPassword: "Signup-test-1",
        acceptedLegal: true,
      }),
    });
    assert.notEqual(unpaid.status, 500);
    const unpaidBody = (await unpaid.json()) as { ok: boolean; error?: string };
    assert.equal(unpaidBody.ok, false);
    assert.match(unpaidBody.error ?? "", /Card checkout is being connected/);
    assert.equal(await prisma.user.findUnique({ where: { email: `pat@${tag}.test` } }), null);

    process.env.STRIPE_SECRET_KEY = "sk_test_signup_dummy";
    process.env.STRIPE_PRICE_STARTER = "price_dummy_starter";
    const configured = await fetch("http://127.0.0.1:43123/api/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: `Stripe ${tag}`,
        plan: "STARTER",
        adminName: "Sky",
        adminEmail: `sky@${tag}.test`,
        adminPassword: "Signup-test-1",
        acceptedLegal: true,
      }),
    });
    assert.notEqual(configured.status, 500);
    const configuredBody = (await configured.json()) as { ok: boolean; checkoutUrl?: string; error?: string };
    if (configuredBody.ok) assert.ok(configuredBody.checkoutUrl);
    else assert.ok(configuredBody.error);
    const leftover = await prisma.user.findUnique({ where: { email: `sky@${tag}.test` } });
    if (leftover?.companyId) companyIds.push(leftover.companyId);
  });

  it("points every marketing Get Started and pricing CTA at app signup", () => {
    const html = readFileSync("marketing/index.html", "utf8");
    assert.match(html, /href="https:\/\/app\.worqtra\.com\/login"/);
    assert.doesNotMatch(html, /href="#pricing">Get Started/);
    const starts = [...html.matchAll(/<a\b[^>]*>\s*(Get Started|Start Starter|Start Growth|Start Business)\s*<\/a>/g)];
    assert.ok(starts.length >= 7);
    for (const match of starts) {
      assert.match(match[0], /https:\/\/app\.worqtra\.com\/signup/);
    }
    assert.match(html, /signup\?plan=STARTER/);
    assert.match(html, /signup\?plan=GROWTH/);
    assert.match(html, /signup\?plan=BUSINESS/);
    assert.doesNotMatch(html, /onrender|Render/);
    const redirect = readFileSync("marketing/signup.html", "utf8");
    assert.match(redirect, /app\.worqtra\.com\/signup/);
    assert.match(redirect, /window\.location\.search/);
  });
});
