import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { configuredAppUrl } from "../src/server/url";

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
});
