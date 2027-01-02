import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billingRows, filterWorkOverview, pageSlice, showingLabel, type WorkItem } from "../src/lib/client-work";

function item(partial: Partial<WorkItem> & Pick<WorkItem, "id" | "kind" | "label">): WorkItem {
  return {
    href: `/${partial.kind}s/${partial.id}`,
    title: partial.title ?? partial.label,
    propertyId: partial.propertyId ?? "prop-1",
    propertyStreet: partial.propertyStreet ?? "1020 Luke St",
    dateLabel: "Created at",
    date: partial.date ?? "2027-01-02T12:00:00.000Z",
    createdAt: partial.createdAt ?? "2027-01-02T12:00:00.000Z",
    status: partial.status ?? "DRAFT",
    amountCents: partial.amountCents ?? 1000,
    balanceCents: partial.balanceCents ?? null,
    bucket: partial.bucket ?? "active",
    ...partial,
  };
}

describe("client work overview", () => {
  const items = [
    item({ id: "r1", kind: "request", label: "Request", title: "Leaky faucet", status: "NEW", bucket: "active", createdAt: "2027-01-04T00:00:00.000Z" }),
    item({ id: "q1", kind: "quote", label: "Quote #12", title: "Kitchen", status: "AWAITING", bucket: "active", createdAt: "2027-01-03T00:00:00.000Z" }),
    item({ id: "j1", kind: "job", label: "Job #8", title: "Paint", status: "COMPLETED", bucket: "archived", createdAt: "2027-01-02T00:00:00.000Z" }),
    item({ id: "i1", kind: "invoice", label: "Invoice #4", title: "Paint", status: "PAID", bucket: "archived", propertyId: "prop-2", createdAt: "2027-01-01T00:00:00.000Z" }),
  ];

  it("defaults to active items and treats no chips as every type", () => {
    const rows = filterWorkOverview(items, { status: "ACTIVE" });
    assert.deepEqual(rows.map((row) => row.id), ["r1", "q1"]);
  });

  it("filters by selected chips, property, and archived status", () => {
    assert.deepEqual(filterWorkOverview(items, { status: "ALL", kinds: ["quote", "invoice"] }).map((row) => row.id), ["q1", "i1"]);
    assert.deepEqual(filterWorkOverview(items, { status: "ARCHIVED", propertyId: "prop-2" }).map((row) => row.id), ["i1"]);
  });

  it("pages ten rows and labels the footer", () => {
    const many = Array.from({ length: 12 }, (_, index) => item({ id: `q${index}`, kind: "quote", label: `Quote #${index}` }));
    const page = pageSlice(many, 2);
    assert.equal(page.rows.length, 2);
    assert.equal(showingLabel(page.start, page.end, page.total, "items"), "Showing 11-12 of 12 items");
  });
});

describe("client billing ledger", () => {
  it("lists invoices as positive amounts and payments as negative amounts", () => {
    const rows = billingRows([
      {
        id: "inv1",
        number: "INV-241",
        status: "PARTIAL",
        issueDate: "2027-01-02T00:00:00.000Z",
        createdAt: "2027-01-02T00:00:00.000Z",
        totalCents: 218000,
        payments: [{ id: "pay1", amountCents: 50000, receivedAt: "2027-01-03T00:00:00.000Z" }],
      },
    ]);
    assert.equal(rows[0]?.label, "Payment");
    assert.equal(rows[0]?.amountCents, -50000);
    assert.equal(rows[0]?.appliedTo, "Invoice #241");
    assert.equal(rows[1]?.label, "Invoice #241");
    assert.equal(rows[1]?.amountCents, 218000);
  });
});
