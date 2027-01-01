import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { portalAppointmentEmail, portalDocumentEmail } from "../src/lib/mail";
import { workOrderNoticeEmail, workOrderOfferEmail } from "../src/lib/work-order-email";

describe("client and vendor email links", () => {
  it("puts a View quote online button and portal fallback on quote emails", () => {
    const mail = portalDocumentEmail({
      message: "Please review quote #1001.",
      link: "https://app.worqtra.com/portal/token/quotes/q1",
      buttonLabel: "View quote online",
      company: "Line Remodeling LLC",
    });
    assert.match(mail.html, /View quote online/);
    assert.match(mail.html, /https:\/\/app\.worqtra\.com\/portal\/token\/quotes\/q1/);
    assert.match(mail.text, /View quote online: https:\/\/app\.worqtra\.com\/portal\/token\/quotes\/q1/);
    assert.doesNotMatch(mail.html.replaceAll("app.worqtra.com", ""), /worqtra/i);
    assert.doesNotMatch(mail.html, /localhost|onrender\.com/i);
  });

  it("puts View invoice online and Pay invoice on payable invoice emails", () => {
    const mail = portalDocumentEmail({
      message: "Please review invoice #1001.",
      link: "https://app.worqtra.com/portal/token/invoices/i1",
      buttonLabel: "View invoice online",
      company: "Line Remodeling LLC",
      payLink: "https://app.worqtra.com/portal/token/invoices/i1",
    });
    assert.match(mail.html, /View invoice online/);
    assert.match(mail.html, /Pay invoice/);
    assert.match(mail.text, /Pay invoice: https:\/\/app\.worqtra\.com\/portal\/token\/invoices\/i1/);
    assert.doesNotMatch(mail.html.replaceAll("app.worqtra.com", ""), /worqtra/i);
  });

  it("links appointment emails to the client portal", () => {
    const mail = portalAppointmentEmail({
      company: "Line Remodeling LLC",
      message: "Your appointment is scheduled.",
      link: "https://app.worqtra.com/portal/token/appointments",
    });
    assert.match(mail.html, /View appointment/);
    assert.match(mail.html, /\/portal\/token\/appointments/);
    assert.doesNotMatch(mail.html.replaceAll("app.worqtra.com", ""), /worqtra/i);
  });

  it("builds the work order offer with payout only and an accept link", () => {
    const mail = workOrderOfferEmail(
      {
        id: "wo1",
        title: "Water heater swap",
        description: "Replace the 40 gallon heater.",
        trades: ["Plumbing"],
        propertyAddress: "100 Main St",
        city: "Austin",
        state: "TX",
        zip: "78701",
        payoutCents: 45000,
        pricingMode: "FIXED_PAYOUT",
        expiresAt: new Date("2027-01-02T18:00:00Z"),
        clientPriceCents: 99000,
      } as never,
      { baseUrl: "https://app.worqtra.com", timeZone: "America/Chicago", now: new Date("2027-01-01T18:00:00Z") },
    );
    assert.equal(mail.subject, "Work order available: Water heater swap – 100 Main St, Austin, TX 78701");
    assert.match(mail.text, /Work order 100 Main St, Austin, TX 78701 \/ Water heater swap is now available for you to accept!/);
    assert.match(mail.html, /Accept or decline work order/);
    assert.match(mail.html, /https:\/\/app\.worqtra\.com\/opportunities\/wo1/);
    assert.match(mail.text, /Vendor contract price: \$450\.00/);
    assert.doesNotMatch(mail.html + mail.text, /990|client price|proposal/i);
    assert.match(mail.text, /Accept deadline:/);
  });

  it("adds an open link to other work order notices", () => {
    const mail = workOrderNoticeEmail({
      subject: "Work order canceled",
      message: "Worqtra canceled Water heater swap.",
      link: "https://app.worqtra.com/opportunities/wo1",
    });
    assert.match(mail.html, /Open work order/);
    assert.match(mail.text, /https:\/\/app\.worqtra\.com\/opportunities\/wo1/);
  });
});
