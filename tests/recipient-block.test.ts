import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { recipientBlock } from "../src/lib/present";

describe("recipient block", () => {
  it("uses the company name and keeps billing separate from the service street", () => {
    const block = recipientBlock(
      {
        name: "Recia Copeland",
        companyName: "Stegner Property Management, LLC",
        firstName: "Recia",
        lastName: "Copeland",
        billingSameAsProperty: false,
        billingLine1: "1020 Luke St # B",
        billingCity: "Fort Collins",
        billingState: "CO",
        billingPostalCode: "80524",
      },
      {
        line1: "2702 Purple Mountain Lane",
        line2: "",
        city: "Fort Collins",
        state: "Colorado",
        postalCode: "80528",
      },
    );
    assert.equal(block.recipientName, "Stegner Property Management, LLC");
    assert.deepEqual(block.billingLines, ["1020 Luke St # B", "Fort Collins, CO 80524"]);
    assert.deepEqual(block.serviceLines, ["2702 Purple Mountain Lane", "Fort Collins, Colorado 80528"]);
    assert.equal(block.serviceLines.includes("Service address"), false);
    assert.equal(block.recipientName.includes("Recia"), false);
  });

  it("shows only the service address when billing matches the property", () => {
    const block = recipientBlock(
      {
        name: "David Chen",
        companyName: "",
        firstName: "David",
        lastName: "Chen",
        billingSameAsProperty: true,
        billingCity: "Austin",
        billingState: "TX",
        billingPostalCode: "78704",
      },
      {
        line1: "90 Barton Springs Rd",
        line2: "",
        city: "Austin",
        state: "TX",
        postalCode: "78704",
      },
    );
    assert.equal(block.recipientName, "David Chen");
    assert.deepEqual(block.billingLines, []);
    assert.deepEqual(block.serviceLines, ["90 Barton Springs Rd", "Austin, TX 78704"]);
  });
});
