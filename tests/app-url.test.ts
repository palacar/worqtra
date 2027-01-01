import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { configuredAppUrl, emailBaseUrl, safeNextPath } from "../src/server/url";

const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
const originalRenderUrl = process.env.RENDER_EXTERNAL_URL;

afterEach(() => {
  if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
  if (originalRenderUrl === undefined) delete process.env.RENDER_EXTERNAL_URL;
  else process.env.RENDER_EXTERNAL_URL = originalRenderUrl;
});

describe("public app URL", () => {
  it("prefers the custom domain over the Render hostname", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://app.worqtra.com/";
    process.env.RENDER_EXTERNAL_URL = "https://worqtra.onrender.com";
    assert.equal(configuredAppUrl(), "https://app.worqtra.com");
  });

  it("falls back to the Render hostname when the custom URL is empty", () => {
    process.env.NEXT_PUBLIC_APP_URL = "";
    process.env.RENDER_EXTERNAL_URL = "https://worqtra.onrender.com/";
    assert.equal(configuredAppUrl(), "https://worqtra.onrender.com");
  });

  it("uses the production app URL in emails when the host is local or onrender", () => {
    const originalNode = process.env.NODE_ENV;
    const originalRender = process.env.RENDER;
    process.env.NEXT_PUBLIC_APP_URL = "https://worqtra-wbqq.onrender.com";
    Object.defineProperty(process.env, "NODE_ENV", { value: "production", configurable: true });
    process.env.RENDER = "true";
    assert.equal(emailBaseUrl(), "https://app.worqtra.com");
    assert.equal(emailBaseUrl("http://127.0.0.1:43123"), "https://app.worqtra.com");
    Object.defineProperty(process.env, "NODE_ENV", { value: originalNode, configurable: true });
    if (originalRender === undefined) delete process.env.RENDER;
    else process.env.RENDER = originalRender;
  });

  it("keeps a safe in-app next path and rejects open redirects", () => {
    assert.equal(safeNextPath("/opportunities/abc"), "/opportunities/abc");
    assert.equal(safeNextPath("https://evil.test"), "");
    assert.equal(safeNextPath("//evil.test"), "");
  });
});
