import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPipeline, layoutVisits } from "../src/lib/pipeline";

describe("pipeline", () => {
  it("keeps a thread on the furthest useful column", () => {
    const cards = buildPipeline({
      requests: [
        { id: "r1", number: "REQ-1", title: "Garage", status: "NEW", clientName: "Anita", updatedAt: "2026-11-30T00:00:00.000Z" },
      ],
      estimates: [
        {
          id: "e1",
          requestId: null,
          number: "EST-1",
          title: "Bath",
          status: "VIEWED",
          expiryDate: null,
          totalCents: 100,
          clientName: "David",
          updatedAt: "2026-11-30T00:00:00.000Z",
        },
      ],
      jobs: [
        {
          id: "j1",
          requestId: null,
          estimateId: null,
          number: "JOB-1",
          title: "Kitchen",
          status: "IN_PROGRESS",
          clientName: "Elena",
          updatedAt: "2026-11-30T00:00:00.000Z",
        },
      ],
      invoices: [
        {
          id: "i1",
          jobId: "j1",
          estimateId: null,
          number: "INV-1",
          status: "PARTIAL",
          dueDate: new Date("2026-12-07T12:00:00.000Z"),
          totalCents: 500,
          balanceCents: 200,
          clientName: "Elena",
          updatedAt: "2026-11-30T00:00:00.000Z",
        },
      ],
    });
    const columns = Object.fromEntries(cards.map((card) => [card.title, card.column]));
    assert.equal(columns.Garage, "requests");
    assert.equal(columns.Bath, "estimates");
    assert.equal(columns.Kitchen, "active");
    assert.equal(cards.find((card) => card.title === "Kitchen")?.amountCents, 200);
  });

  it("offsets overlapping visits", () => {
    const laid = layoutVisits([
      { id: "a", startMin: 60, endMin: 180 },
      { id: "b", startMin: 90, endMin: 150 },
    ]);
    assert.equal(laid[0].cols, 2);
    assert.notEqual(laid[0].col, laid[1].col);
  });
});
