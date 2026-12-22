export function portalRecordMatches(fields: Array<string | null | undefined>, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields
    .filter((field): field is string => Boolean(field && field.trim()))
    .join(" ")
    .toLowerCase()
    .includes(needle);
}
