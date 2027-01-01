import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_INVOICE_DISCLAIMER,
  DEFAULT_QUOTE_DISCLAIMER,
  companyDisclaimer,
  initialEditorSections,
  sectionLabels,
} from "../src/lib/document-sections";

describe("document editor sections", () => {
  it("starts a new document with the contract section and no introduction", () => {
    const sections = initialEditorSections({ isNew: true, terms: DEFAULT_QUOTE_DISCLAIMER });
    assert.equal(sections.introduction, false);
    assert.equal(sections.images, false);
    assert.equal(sections.clientMessage, false);
    assert.equal(sections.attachments, false);
    assert.equal(sections.contract, true);
  });

  it("keeps sections that an existing document already has", () => {
    const sections = initialEditorSections({
      isNew: false,
      descriptionOfWork: "Scope from the last visit",
      clientMessage: "Thanks for the photos",
      terms: "",
      imageCount: 2,
    });
    assert.equal(sections.introduction, true);
    assert.equal(sections.clientMessage, true);
    assert.equal(sections.images, true);
    assert.equal(sections.contract, false);
  });

  it("uses company disclaimer text and Spanish chip labels", () => {
    assert.equal(companyDisclaimer("estimate", { estimateDisclaimer: "", estimateTerms: "" }), DEFAULT_QUOTE_DISCLAIMER);
    assert.equal(companyDisclaimer("estimate", { estimateTerms: "Deposit schedules the work." }), "Deposit schedules the work.");
    assert.equal(companyDisclaimer("invoice", { invoiceDisclaimer: DEFAULT_QUOTE_DISCLAIMER, invoiceTerms: "" }), DEFAULT_INVOICE_DISCLAIMER);
    assert.equal(companyDisclaimer("invoice", { invoiceTerms: "Payment due in 14 days. One-year workmanship warranty." }), "Payment due in 14 days. One-year workmanship warranty.");
    assert.equal(sectionLabels("es").addSection, "+ Agregar sección");
    assert.equal(sectionLabels("es").clientMessage, "Mensaje al cliente");
  });
});
