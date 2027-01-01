import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inflateSync } from "node:zlib";
import { renderPdf } from "../src/lib/pdf";
import { companyHeaderLines, descriptionBlocks } from "../src/lib/document-brand";

function haystack(buffer: Buffer) {
  const raw = buffer.toString("latin1");
  const parts = [raw];
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(raw))) {
    try {
      parts.push(inflateSync(Buffer.from(match[1], "latin1")).toString("latin1"));
    } catch {
      parts.push(match[1]);
    }
  }
  const decoded = parts.join("\n");
  const hex = [...decoded.matchAll(/<([0-9A-Fa-f]+)>/g)].map((item) => Buffer.from(item[1], "hex").toString("latin1"));
  return `${decoded}\n${hex.join("")}`;
}

describe("quote and invoice pdf layout", () => {
  it("renders a white-label quote with recipient, line columns, and page footer", async () => {
    const pdf = await renderPdf({
      brandColor: "#9a3412",
      companyName: "Line Remodeling LLC",
      companyLines: [],
      company: {
        addressLine: "418 W 6th St",
        city: "Austin",
        state: "TX",
        postalCode: "78701",
        phone: "(512) 555-0148",
        email: "hello@lineremodeling.test",
        website: "lineremodeling.test",
      },
      docType: "ESTIMATE",
      number: "2031",
      status: "Draft",
      title: "Kitchen",
      descriptionOfWork: "Intro paragraph.\n***Work to Be Performed***\n- Protect floors\n- Install cabinets",
      billTo: ["Elena Vasquez"],
      billingLines: ["100 Main St", "Austin, TX 78701"],
      site: ["Service", "200 Oak St"],
      recipientName: "Elena Vasquez",
      sentLabel: "Created",
      sentValue: "Jan 1, 2027",
      meta: [],
      lines: [
        {
          description: "Cabinet install",
          details: "Hang uppers and lowers.\nAdjust doors after.",
          quantity: "1",
          rate: "$1,800.00",
          amount: "$1,800.00",
        },
      ],
      totals: [
        { label: "Subtotal", value: "$1,800.00" },
        { label: "Tax", value: "$0.00" },
        { label: "Total", value: "$1,800.00", emphasis: true },
      ],
      notes: "",
      clientMessage: "Thanks for the photos.",
      terms: "This quote is valid for 30 days from the date issued.",
      workOrder: "",
      customFields: [{ label: "Gate code", value: "   " }],
    });
    const text = haystack(pdf);
    assert.match(text, /RECIPIENT/);
    assert.match(text, /Product\/Service/);
    assert.match(text, /Quote #2031/);
    assert.match(text, /1 of 2 pages|2 of 2 pages/);
    assert.match(text, /Work to Be Performed/);
    assert.match(text, /Thanks for the photos/);
    assert.match(text, /valid for 30 days/);
    assert.doesNotMatch(text, /Client message/);
    assert.doesNotMatch(text, /Contract \/ Disclaimer/);
    assert.doesNotMatch(text, /Property ID/);
    assert.doesNotMatch(text, /Work order #/);
    assert.doesNotMatch(text, /Gate code/);
    assert.doesNotMatch(text, /Worqtra/);
    assert.equal(companyHeaderLines({ addressLine: "418 W 6th St", city: "Austin", state: "TX", postalCode: "78701", phone: "512", email: "a@b.c", website: "site.test" }).contact, "512 | a@b.c | site.test");
    assert.equal(descriptionBlocks("***Work to Be Performed***")[0]?.heading, true);

    const withPropertyId = await renderPdf({
      brandColor: "#9a3412",
      companyName: "Line Remodeling LLC",
      companyLines: [],
      docType: "ESTIMATE",
      number: "2031",
      status: "Draft",
      title: "Kitchen",
      billTo: ["Elena Vasquez"],
      site: [],
      meta: [],
      lines: [],
      totals: [{ label: "Total", value: "$1.00", emphasis: true }],
      notes: "",
      terms: "",
      customFields: [{ label: "Property ID", value: "PR-88" }],
    });
    assert.match(haystack(withPropertyId), /Property ID/);
    assert.match(haystack(withPropertyId), /PR-88/);
  });
});
