export function WorqtraJobBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-[#9a3412] bg-[#0e1c36] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white ${className}`}
    >
      Worqtra Job
    </span>
  );
}
