/** "Check your answers" list: label and value pairs with clear dividers. */
export function SummaryList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="border-t border-line text-lg">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-1 border-b border-line py-3 sm:grid-cols-[minmax(10rem,14rem)_1fr] sm:gap-4">
          <dt className="font-bold text-ink">{k}</dt>
          <dd className="text-ink">{v || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
