import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { propertyUsageMessage } from "../src/lib/property-usage";

describe("property usage message", () => {
  it("is empty when nothing uses the property", () => {
    assert.equal(propertyUsageMessage({ requests: 0, quotes: 0, jobs: 0, invoices: 0 }), "");
  });

  it("lists jobs and quotes in the archive prompt", () => {
    assert.equal(
      propertyUsageMessage({ requests: 0, quotes: 2, jobs: 3, invoices: 0 }),
      "This property is used on 3 jobs and 2 quotes. Archive it instead?",
    );
  });
});
