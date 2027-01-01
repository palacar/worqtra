import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LEGAL_ADDRESS, LEGAL_ENTITY_NAME, LEGAL_VERSIONS } from "../src/lib/legal";
import { DPA_DOC, PRIVACY_DOC, TERMS_DOC } from "../src/lib/legal-docs";

describe("legal documents", () => {
  it("uses Worqtra LLC and the Henderson mailing address", () => {
    assert.equal(LEGAL_ENTITY_NAME, "Worqtra LLC");
    assert.equal(LEGAL_ADDRESS, "9670 Dallas St Unit G, Henderson, CO 80640");
    assert.equal(LEGAL_VERSIONS.terms, "v1");
    const text = [...TERMS_DOC.sections, ...PRIVACY_DOC.sections, ...DPA_DOC.sections].flatMap((section) => section.body).join("\n");
    assert.match(text, /Worqtra LLC/);
    assert.match(text, /9670 Dallas St Unit G, Henderson, CO 80640/);
    assert.match(text, /Colorado/);
    assert.doesNotMatch(text, /\[mailing address\]/i);
  });
});
