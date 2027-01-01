export const LEGAL_ENTITY_NAME = process.env.LEGAL_ENTITY_NAME?.trim() || "Worqtra LLC";
export const LEGAL_ADDRESS = process.env.LEGAL_ADDRESS?.trim() || "9670 Dallas St Unit G, Henderson, CO 80640";
export const LEGAL_CONTACT_EMAIL = "support@worqtra.com";
export const LEGAL_EFFECTIVE_DATE = "January 1, 2027";
export const LEGAL_COPYRIGHT = `© 2027 ${LEGAL_ENTITY_NAME}`;

export const LEGAL_VERSIONS = {
  terms: "v1",
  privacy: "v1",
  dpa: "v1",
} as const;

export function legalContactBlock() {
  return `${LEGAL_ENTITY_NAME}\n${LEGAL_ADDRESS}\n${LEGAL_CONTACT_EMAIL}`;
}
