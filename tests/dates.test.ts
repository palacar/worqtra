import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPastDue, mondayKey, todayKey, zonedDateTime } from "../src/lib/dates";
import { dateKeyToNoonUtc } from "../src/lib/dates";

describe("business timezone", () => {
  it("places Chicago wall time on the right UTC instant", () => {
    assert.equal(zonedDateTime("2026-11-30", "08:00").toISOString(), "2026-11-30T14:00:00.000Z");
    assert.equal(zonedDateTime("2026-07-15", "08:00").toISOString(), "2026-07-15T13:00:00.000Z");
  });

  it("treats a due date as overdue only after that calendar day", () => {
    const now = new Date("2026-11-30T18:00:00.000Z");
    assert.equal(isPastDue(dateKeyToNoonUtc("2026-11-29"), now), true);
    assert.equal(isPastDue(dateKeyToNoonUtc("2026-11-30"), now), false);
    assert.match(todayKey(now), /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(mondayKey("2026-11-30"), "2026-11-30");
  });
});
