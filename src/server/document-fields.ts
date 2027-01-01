import { prisma } from "@/lib/db";

export type DocumentFieldInput = {
  fieldId?: string;
  label?: string;
  value: string;
  remove?: boolean;
};

export async function listDocumentFieldDefs(companyId: string, appliesTo: string, documentId?: string | null) {
  return prisma.documentFieldDef.findMany({
    where: {
      companyId,
      appliesTo,
      OR: [{ documentId: null }, ...(documentId ? [{ documentId }] : [])],
    },
    orderBy: { sortOrder: "asc" },
  });
}

export async function saveDocumentFields(
  companyId: string,
  appliesTo: string,
  documentId: string,
  fields: DocumentFieldInput[] | undefined,
) {
  if (!fields?.length) return;
  for (const field of fields) {
    if (field.remove && field.fieldId) {
      const owned = await prisma.documentFieldDef.findFirst({
        where: { id: field.fieldId, companyId, appliesTo, documentId },
      });
      if (owned) await prisma.documentFieldDef.delete({ where: { id: owned.id } });
      continue;
    }
    let def = field.fieldId
      ? await prisma.documentFieldDef.findFirst({
          where: {
            id: field.fieldId,
            companyId,
            appliesTo,
            OR: [{ documentId: null }, { documentId }],
          },
        })
      : null;
    const label = field.label?.trim() || "";
    if (!def && label) {
      def = await prisma.documentFieldDef.create({
        data: { companyId, appliesTo, label, documentId },
      });
    }
    if (!def) continue;
    await prisma.documentFieldValue.upsert({
      where: { fieldId_documentId: { fieldId: def.id, documentId } },
      update: { value: field.value },
      create: { fieldId: def.id, documentId, value: field.value },
    });
  }
}

export async function documentCustomFields(documentId: string) {
  const values = await prisma.documentFieldValue.findMany({
    where: { documentId },
    include: { field: true },
    orderBy: { field: { sortOrder: "asc" } },
  });
  return values.filter((row) => row.value.trim()).map((row) => ({ label: row.field.label, value: row.value.trim() }));
}
