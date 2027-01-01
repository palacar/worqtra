import { prisma } from "@/lib/db";

export async function saveDocumentFields(
  companyId: string,
  appliesTo: string,
  documentId: string,
  fields: { fieldId: string; value: string }[] | undefined,
) {
  if (!fields?.length) return;
  for (const field of fields) {
    const def = await prisma.documentFieldDef.findFirst({ where: { id: field.fieldId, companyId, appliesTo } });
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
