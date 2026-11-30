import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { agingBucket, computeTotals, invoiceDisplayStatus, jobProfit, lineAmountCents } from "../src/lib/billing-math";
import { dateKeyToNoonUtc } from "../src/lib/dates";
import { monthlyCents } from "../src/lib/plans";
import { laborCents } from "../src/lib/format";

describe("document totals", () => {
  it("taxes only taxable lines and spreads a percent discount", () => {
    const totals = computeTotals({
      lines: [
        { description: "Labor", quantity: 2, unitPriceCents: 10000, taxable: true },
        { description: "Permit", quantity: 1, unitPriceCents: 5000, taxable: false },
      ],
      taxPercent: 10,
      discountType: "PERCENT",
      discountPercent: 10,
    });
    assert.equal(totals.subtotalCents, 25000);
    assert.equal(totals.discountTotalCents, 2500);
    assert.equal(totals.taxCents, 1800);
    assert.equal(totals.totalCents, 24300);
  });

  it("caps a fixed discount at the subtotal", () => {
    const totals = computeTotals({
      lines: [{ description: "Visit", quantity: 1.5, unitPriceCents: 8000, taxable: true }],
      taxPercent: 0,
      discountType: "FIXED",
      discountCents: 999999,
    });
    assert.equal(lineAmountCents({ quantity: 1.5, unitPriceCents: 8000 }), 12000);
    assert.equal(totals.discountTotalCents, 12000);
    assert.equal(totals.totalCents, 0);
  });
});

describe("invoice status and aging", () => {
  const due = dateKeyToNoonUtc("2026-11-01");
  const now = new Date("2026-11-30T18:00:00.000Z");

  it("shows overdue when a balance remains past the due date", () => {
    assert.equal(
      invoiceDisplayStatus({ status: "SENT", dueDate: due, balanceCents: 100, totalCents: 100 }, now),
      "OVERDUE",
    );
    assert.equal(
      invoiceDisplayStatus({ status: "PARTIAL", dueDate: due, balanceCents: 40, totalCents: 100 }, now),
      "OVERDUE",
    );
    assert.equal(
      invoiceDisplayStatus({ status: "SENT", dueDate: dateKeyToNoonUtc("2026-11-30"), balanceCents: 100, totalCents: 100 }, now),
      "SENT",
    );
  });

  it("buckets aging from days past due", () => {
    assert.equal(agingBucket(0), "current");
    assert.equal(agingBucket(18), "1-30");
    assert.equal(agingBucket(45), "31-60");
    assert.equal(agingBucket(91), "90+");
  });
});

describe("plans and labor", () => {
  it("prices seats the way the README describes", () => {
    assert.equal(monthlyCents("STARTER", 3), 4900);
    assert.equal(monthlyCents("STARTER", 5), 6500);
    assert.equal(monthlyCents("PRO", 8), 9900);
    assert.equal(monthlyCents("TEAM", 3), 18500);
  });

  it("rounds labor cost from hours and the hourly rate", () => {
    assert.equal(laborCents(1.5, 3800), 5700);
    assert.equal(jobProfit({ invoicedCents: 10000, laborCents: 2000, expenseCents: 500 }).profitCents, 7500);
  });
});
