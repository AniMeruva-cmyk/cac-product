import type { ReactNode } from 'react';

export function Prose({ title, lead, children, updated, updatedLabel = 'Last updated' }: { title: string; lead?: ReactNode; children: ReactNode; updated?: string; updatedLabel?: string }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-ink">{title}</h1>
      {lead && <p className="mt-3 text-lg text-ink-2">{lead}</p>}
      {updated && <p className="mt-2 text-base text-ink-2">{updatedLabel} {updated}</p>}
      <div className="prose-mr mt-8 space-y-4 text-lg leading-relaxed text-ink-2 [&_a]:font-medium [&_a]:text-accent [&_a:hover]:underline [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink">{children}</div>
    </article>
  );
}
