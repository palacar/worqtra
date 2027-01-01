export const DEFAULT_QUOTE_DISCLAIMER =
  "This quote is valid for 30 days from the date issued. After that period, prices and availability may be subject to change.";

export const DEFAULT_INVOICE_DISCLAIMER =
  "Payment is due by the due date on this invoice. Workmanship is warranted for one year from completion unless this invoice states a different warranty.";

export const DEFAULT_JOB_DISCLAIMER =
  "This job covers the work described on this document. Contact the office with any questions before work begins.";

export type DocumentMode = "estimate" | "invoice" | "job";

export function companyDisclaimer(
  mode: DocumentMode,
  company?: {
    estimateDisclaimer?: string | null;
    estimateTerms?: string | null;
    invoiceDisclaimer?: string | null;
    invoiceTerms?: string | null;
    jobDisclaimer?: string | null;
  } | null,
) {
  if (mode === "invoice") {
    const terms = company?.invoiceTerms?.trim() || "";
    if (terms) return terms;
    const disclaimer = company?.invoiceDisclaimer?.trim() || "";
    if (disclaimer && disclaimer !== DEFAULT_QUOTE_DISCLAIMER) return disclaimer;
    return DEFAULT_INVOICE_DISCLAIMER;
  }
  if (mode === "job") return company?.jobDisclaimer?.trim() || DEFAULT_JOB_DISCLAIMER;
  return company?.estimateTerms?.trim() || company?.estimateDisclaimer?.trim() || DEFAULT_QUOTE_DISCLAIMER;
}

export function sectionLabels(lang: "en" | "es" = "en") {
  if (lang === "es") {
    return {
      addSection: "+ Agregar sección",
      introduction: "Introducción",
      attachments: "Adjuntos",
      images: "Imágenes",
      clientMessage: "Mensaje al cliente",
      contract: "Contrato / Aviso",
      remove: "Quitar",
    };
  }
  return {
    addSection: "+ Add section",
    introduction: "Introduction",
    attachments: "Attachments",
    images: "Images",
    clientMessage: "Client message",
    contract: "Contract / Disclaimer",
    remove: "Remove",
  };
}

export function initialEditorSections(input: {
  isNew: boolean;
  descriptionOfWork?: string | null;
  clientMessage?: string | null;
  terms?: string | null;
  imageCount?: number;
  attachmentCount?: number;
}) {
  return {
    introduction: Boolean(input.descriptionOfWork?.trim()),
    clientMessage: Boolean(input.clientMessage?.trim()),
    images: (input.imageCount ?? 0) > 0,
    attachments: (input.attachmentCount ?? 0) > 0,
    contract: input.isNew ? true : Boolean(input.terms?.trim()),
  };
}
