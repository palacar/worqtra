import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { promoShareActive, promoShareUrl } from "../src/lib/promo-share";

describe("promo share links", () => {
  it("builds a public signup link that keeps the promo code", () => {
    assert.equal(promoShareUrl("launch50"), "https://worqtra.com/signup?promo=LAUNCH50");
    assert.equal(promoShareActive({ revokedAt: null, expiresAt: null, active: true }), true);
    assert.equal(promoShareActive({ revokedAt: new Date(), active: true }), false);
    assert.equal(promoShareActive({ expiresAt: "2020-01-01", active: false }), false);
  });

  it("sends the marketing signup path to the app and keeps the query string", () => {
    const html = readFileSync("marketing/signup.html", "utf8");
    assert.match(html, /https:\/\/app\.worqtra\.com\/signup/);
    assert.match(html, /window\.location\.search/);
    assert.match(html, /location\.replace/);
  });
});
