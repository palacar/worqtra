import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const banned = [
  /Line Remodeling runs the company/i,
  /subscribe to the same workspace/i,
  /Line Remodeling LLC is the first workspace/i,
  /Estimates and invoices stay branded to each company/i,
];

function source(file: string) {
  return readFileSync(path.join(process.cwd(), file), "utf8");
}

describe("platform ownership copy", () => {
  it("keeps login free of ownership and marketing blurbs", async () => {
    const login = source("src/app/login/page.tsx");
    for (const pattern of banned) assert.doesNotMatch(login, pattern);
    assert.doesNotMatch(login, /owns and operates/i);
    assert.match(login, /Sign in/);
    assert.match(login, /worqtra-logo-full/);

    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify the login page.");
    const response = await fetch("http://127.0.0.1:43123/login");
    assert.equal(response.status, 200);
    const html = await response.text();
    for (const pattern of banned) assert.doesNotMatch(html, pattern);
    assert.match(html, /Sign in/);
    assert.match(html, /Client Portal Sign In/);
    assert.doesNotMatch(html, /Demo accounts/);
    assert.doesNotMatch(html, /Worqtra-demo-2026/);
    assert.doesNotMatch(html, /carlos@lineremodeling\.test/);
    assert.doesNotMatch(source("src/components/login-form.tsx"), /DEMO_ACCOUNTS|DEMO_PASSWORD|Demo accounts/);
  });

  it("never claims Line Remodeling owns Worqtra or that companies share a workspace", () => {
    const files = [
      "src/app/login/page.tsx",
      "src/app/signup/page.tsx",
      "src/app/(master)/master/page.tsx",
      "src/app/(workspace)/settings/page.tsx",
      "src/lib/demo-accounts.ts",
      "README.md",
      "marketing/index.html",
    ];
    for (const file of files) {
      const text = source(file);
      for (const pattern of banned) assert.doesNotMatch(text, pattern, file);
    }
    assert.match(source("README.md"), /Worqtra owns and operates/);
    assert.match(source("src/app/signup/page.tsx"), /isolated workspace/);
    assert.match(source("src/lib/demo-accounts.ts"), /Demo subscriber/);
  });
});
