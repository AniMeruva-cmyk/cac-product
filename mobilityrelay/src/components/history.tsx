'use client';

import type { AuditEvent } from '@/lib/domain/types';
import { fmtDateTime } from './status';

/** Timestamped status history for one record, from the audit trail. */
export function History({ events, empty = 'No history yet.' }: { events: AuditEvent[]; empty?: string }) {
  if (!events.length) return <p className="text-sm text-ink-2">{empty}</p>;
  return (
    <ol className="relative space-y-3 border-l border-line pl-4">
      {events
        .slice()
        .reverse()
        .map((e) => (
          <li key={e.id} className="relative">
            <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent" aria-hidden />
            <p className="text-sm text-ink">{e.summary}</p>
            <p className="text-xs text-ink-3">
              <time dateTime={e.at}>{fmtDateTime(e.at)}</time> · {e.actor}
            </p>
          </li>
        ))}
    </ol>
  );
}
