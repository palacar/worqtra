export function propertyUsageMessage(counts: { requests: number; quotes: number; jobs: number; invoices: number }) {
  const parts = [
    counts.jobs ? `${counts.jobs} job${counts.jobs === 1 ? "" : "s"}` : "",
    counts.quotes ? `${counts.quotes} quote${counts.quotes === 1 ? "" : "s"}` : "",
    counts.invoices ? `${counts.invoices} invoice${counts.invoices === 1 ? "" : "s"}` : "",
    counts.requests ? `${counts.requests} request${counts.requests === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  if (!parts.length) return "";
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `This property is used on ${list}. Archive it instead?`;
}
