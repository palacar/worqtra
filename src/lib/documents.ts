import { z } from "zod";

export const lineSchema = z.object({
  id: z.string().optional(),
  description: z.string().trim().max(200),
  details: z.string().max(4000).optional().nullable().transform((value) => value?.trim() || null),
  quantity: z.number().min(0).max(100000),
  kind: z.enum(["ITEM", "TEXT"]).optional().default("ITEM"),
  unitPriceCents: z.number().int().min(0).max(100_000_000),
  taxable: z.boolean(),
});

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.");

const baseDocument = {
  clientId: z.string().min(1, "Choose a client."),
  propertyId: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value || null),
  title: z.string().trim().min(1, "Add a title.").max(160),
  issueDate: dateKey,
  taxPercent: z.number().min(0).max(30),
  discountType: z.enum(["NONE", "PERCENT", "FIXED"]),
  discountPercent: z.number().min(0).max(100).optional(),
  discountCents: z.number().int().min(0).optional(),
  notes: z.string().max(4000).optional().default(""),
  terms: z.string().max(4000).optional().default(""),
  internalNote: z.string().max(4000).optional().default(""),
  lines: z.array(lineSchema).min(1, "Add at least one line.").max(80),
};

export const estimateInputSchema = z.object({
  ...baseDocument,
  title: z.string().trim().max(160).optional().default(""),
  number: z.string().trim().max(40).optional(),
  salespersonId: z.string().nullable().optional().transform((value) => value || null),
  customFields: z.array(z.object({
    fieldId: z.string().optional(),
    label: z.string().trim().max(80).optional(),
    value: z.string().max(200),
    remove: z.boolean().optional(),
  })).optional().default([]),
  descriptionOfWork: z.string().max(4000).optional().default(""),
  clientMessage: z.string().max(4000).optional().default(""),
  clientWorkOrder: z.string().trim().max(80).optional().default(""),
  hideQty: z.boolean().optional().default(false),
  hideUnitPrice: z.boolean().optional().default(false),
  hideLineTotal: z.boolean().optional().default(false),
  hideTotals: z.boolean().optional().default(false),
  depositType: z.enum(["NONE", "FIXED", "PERCENT"]).optional().default("NONE"),
  depositCents: z.number().int().min(0).optional().default(0),
  depositPercent: z.number().min(0).max(100).optional().default(0),
  applyDisclaimer: z.boolean().optional().default(false),
  expiryDate: dateKey.nullable().optional().transform((value) => value || null),
  requestId: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value || null),
});

export const invoiceInputSchema = z.object({
  ...baseDocument,
  dueDate: dateKey,
  paymentTerms: z.string().optional().default("NET_30"),
  number: z.string().trim().max(40).optional(),
  salespersonId: z.string().nullable().optional().transform((value) => value || null),
  customFields: z.array(z.object({
    fieldId: z.string().optional(),
    label: z.string().trim().max(80).optional(),
    value: z.string().max(200),
    remove: z.boolean().optional(),
  })).optional().default([]),
  jobId: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value || null),
  estimateId: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value || null),
  allowCardPayments: z.boolean().optional(),
  clientMessage: z.string().max(4000).optional().default(""),
  clientWorkOrder: z.string().trim().max(80).optional().default(""),
  hideQty: z.boolean().optional().default(false),
  hideUnitPrice: z.boolean().optional().default(false),
  hideLineTotal: z.boolean().optional().default(false),
  hideTotals: z.boolean().optional().default(false),
  depositType: z.enum(["NONE", "FIXED", "PERCENT"]).optional().default("NONE"),
  depositCents: z.number().int().min(0).optional().default(0),
  depositPercent: z.number().min(0).max(100).optional().default(0),
  applyDisclaimer: z.boolean().optional().default(false),
});

export type EstimateInput = z.infer<typeof estimateInputSchema>;
export type InvoiceInput = z.infer<typeof invoiceInputSchema>;
