export function MetricsChart({
  points,
}: {
  points: { month: string; mrrCents: number; newCents: number; expansionCents: number; churnCents: number }[];
}) {
  const width = 640;
  const height = 220;
  const max = Math.max(1, ...points.map((point) => point.mrrCents));
  const coords = points.map((point, index) => {
    const x = 24 + (index * (width - 48)) / Math.max(points.length - 1, 1);
    const y = height - 28 - (point.mrrCents / max) * (height - 56);
    return `${x},${y}`;
  });
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-paper p-4">
      <h2 className="font-serif text-2xl">12-month MRR</h2>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 h-56 w-full" role="img" aria-label="Twelve month MRR trend">
        <polyline fill="none" stroke="#9a3412" strokeWidth="3" points={coords.join(" ")} />
        {points.map((point, index) => {
          const x = 24 + (index * (width - 48)) / Math.max(points.length - 1, 1);
          return (
            <text key={point.month} x={x} y={height - 8} textAnchor="middle" fontSize="10" fill="#57534e">
              {point.month.slice(5)}
            </text>
          );
        })}
      </svg>
      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        {points.slice(-3).map((point) => (
          <li key={point.month} className="rounded-xl bg-stone-50 px-3 py-2">
            <p className="font-medium">{point.month}</p>
            <p>New ${(point.newCents / 100).toFixed(0)} · Expansion ${(point.expansionCents / 100).toFixed(0)} · Churn ${(point.churnCents / 100).toFixed(0)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
