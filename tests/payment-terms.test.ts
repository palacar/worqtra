import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dueDateForTerms, paymentTermsLabel } from "../src/lib/payment-terms";

describe("payment terms", () => {
  it("labels company defaults and computes net dates", () => {
    assert.equal(paymentTermsLabel("NET_30"), "Net 30");
    assert.equal(dueDateForTerms("2027-03-01", "NET_7"), "2027-03-08");
    assert.equal(dueDateForTerms("2027-02-01", "END_OF_MONTH"), "2027-02-28");
  });
});
