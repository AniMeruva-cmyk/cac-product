'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { cn } from '@/components/ui/primitives';
import type { Snapshot } from '@/lib/domain/types';

export interface Stage { label: string; done: boolean; current?: boolean; hint?: string; href?: string }

function activeHandoff(s: Snapshot, key: 'equipmentId' | 'requestId', id: string) {
  return [...s.handoffs].reverse().find((h) => h[key] === id && h.status !== 'cancelled' && h.status !== 'expired');
}
function proposed(s: Snapshot, key: 'equipmentId' | 'requestId', id: string) {
  const run = s.matchRuns[s.matchRuns.length - 1];
  return run?.proposals.find((p) => p[key] === id && p.status === 'proposed');
}

export function donationStages(s: Snapshot, id: string): Stage[] {
  const e = s.equipment.find((x) => x.id === id)!;
  const h = activeHandoff(s, 'equipmentId', id);
  const p = proposed(s, 'equipmentId', id);
  const inspected = e.inspection !== 'pending';
  const st = h?.status;
  const stages: Stage[] = [
    { label: 'Submitted', done: true },
    { label: e.inspection === 'rejected' ? 'Inspection: not accepted' : 'Inspected and approved', done: inspected, hint: 'Coordinator: open Inventory and record an inspection.', href: '/demo/inventory' },
    { label: 'Proposed by the optimizer', done: !!p || !!h, hint: 'Coordinator: open Matching and run the optimizer.', href: '/demo/matching' },
    { label: 'Match approved by a coordinator', done: !!h, hint: 'Coordinator: approve the proposal on the Matching page.', href: '/demo/matching' },
    { label: 'Reserved for pickup', done: st === 'reserved' || st === 'handed_off' || st === 'completed', hint: 'Coordinator: reserve it on Handoffs.', href: '/demo/handoffs' },
    { label: 'Handed off', done: st === 'handed_off' || st === 'completed', href: '/demo/handoffs' },
  ];
  markCurrent(stages);
  return stages;
}

export function requestStages(s: Snapshot, id: string): Stage[] {
  const r = s.requests.find((x) => x.id === id)!;
  const h = activeHandoff(s, 'requestId', id);
  const p = proposed(s, 'requestId', id);
  const st = h?.status;
  const stages: Stage[] = [
    { label: 'Submitted', done: true },
    { label: 'Verified by the organization', done: r.verification === 'verified', hint: 'Coordinator: verify it on the Requests page.', href: '/demo/requests' },
    { label: 'Proposed by the optimizer', done: !!p || !!h, hint: 'Coordinator: run the optimizer on Matching. If nothing compatible is available, it waits.', href: '/demo/matching' },
    { label: 'Equipment set aside (approved)', done: !!h, hint: 'Coordinator: approve the proposal.', href: '/demo/matching' },
    { label: 'Pickup scheduled', done: st === 'reserved' || st === 'handed_off' || st === 'completed', href: '/demo/handoffs' },
    { label: 'Received', done: st === 'handed_off' || st === 'completed', href: '/demo/handoffs' },
  ];
  markCurrent(stages);
  return stages;
}

function markCurrent(st: Stage[]) {
  const i = st.findIndex((x) => !x.done);
  if (i >= 0) st[i]!.current = true;
}

export function Journey({ stages }: { stages: Stage[] }) {
  return (
    <ol className="mt-3 space-y-2" aria-label="Progress">
      {stages.map((s) => (
        <li key={s.label} className="flex items-start gap-2 text-sm" aria-current={s.current ? 'step' : undefined}>
          <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px]', s.done ? 'border-accent bg-accent text-accent-ink' : s.current ? 'border-accent text-accent' : 'border-line text-ink-3')}>
            {s.done ? <Check className="h-3 w-3" aria-hidden /> : null}
          </span>
          <span>
            <span className={s.done ? 'text-ink' : s.current ? 'font-medium text-ink' : 'text-ink-3'}>{s.label}{s.done ? <span className="sr-only"> (done)</span> : null}</span>
            {s.current && s.hint && (
              <span className="block text-xs text-ink-2">
                {s.hint} {s.href && <Link href={s.href} className="font-medium text-accent hover:underline">Go there</Link>}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
