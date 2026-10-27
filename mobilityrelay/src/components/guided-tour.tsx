'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Circle, Compass, X } from 'lucide-react';
import { Button, cn } from '@/components/ui/primitives';
import { useWorkspace } from '@/lib/data/workspace';

const KEY = 'mobilityrelay:tour';
export const TOUR_EVIDENCE_EVENT = 'mobilityrelay:evidence-run';

interface TourState {
  startedAt: string | null;
  visited: string[];
  evidence: boolean;
}
const EMPTY: TourState = { startedAt: null, visited: [], evidence: false };

function readState(): TourState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...EMPTY, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return EMPTY;
}
function writeState(s: TourState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

/** Call from the evidence lab when an experiment finishes. */
export function markEvidenceRun() {
  const s = readState();
  if (s.startedAt && !s.evidence) writeState({ ...s, evidence: true });
  window.dispatchEvent(new Event(TOUR_EVIDENCE_EVENT));
}

/**
 * Optional, non-blocking walkthrough. Each step is marked done only when the
 * corresponding real action has happened (detected from the audit trail or
 * from visiting the page), so nothing is faked.
 */
export function GuidedTour() {
  const { snapshot } = useWorkspace();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState<TourState>(EMPTY);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => setSt(readState()), []);
  useEffect(() => {
    const h = () => setSt(readState());
    window.addEventListener(TOUR_EVIDENCE_EVENT, h);
    return () => window.removeEventListener(TOUR_EVIDENCE_EVENT, h);
  }, []);
  useEffect(() => {
    setSt((s) => {
      if (!s.startedAt || s.visited.includes(path)) return s;
      const next = { ...s, visited: [...s.visited, path] };
      writeState(next);
      return next;
    });
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);

  const did = useCallback(
    (...actions: string[]) => !!st.startedAt && !!snapshot?.audit.some((a) => a.at >= st.startedAt! && actions.includes(a.action)),
    [snapshot, st.startedAt],
  );
  const steps = useMemo(
    () => [
      { label: 'Review pending equipment', hint: 'Open Inventory and filter to Pending inspection.', href: '/demo/inventory?inspection=pending', done: st.visited.includes('/demo/inventory') },
      { label: 'Approve an eligible item', hint: 'Open a pending item and record an approval.', href: '/demo/inventory?inspection=pending', done: did('equipment.approved') },
      { label: 'Inspect the waiting list', hint: 'See who is waiting, their urgency and requirements.', href: '/demo/requests', done: st.visited.includes('/demo/requests') },
      { label: 'Run the matching engine', hint: 'Press Run matching to optimize the whole queue.', href: '/demo/matching', done: did('match.run') },
      { label: 'Compare both allocation methods', hint: 'Same data, first-come vs. optimized.', href: '/demo/compare', done: st.visited.includes('/demo/compare') },
      { label: 'Approve an assignment', hint: 'Select a proposal, read why, and approve it.', href: '/demo/matching', done: did('handoff.approved', 'handoff.override') },
      { label: 'Confirm a handoff', hint: 'Reserve the item, then mark it handed off.', href: '/demo/handoffs', done: did('handoff.handed_off') },
      { label: 'Explore simulation evidence', hint: 'Run a seeded experiment in the Evidence lab.', href: '/demo/evidence', done: st.evidence },
    ],
    [st, did],
  );
  const doneCount = steps.filter((s) => s.done).length;

  const start = () => {
    const s: TourState = { startedAt: new Date().toISOString(), visited: [path], evidence: false };
    writeState(s);
    setSt(s);
  };

  return (
    <div className="relative">
      <Button size="sm" variant={st.startedAt ? 'subtle' : 'secondary'} icon={<Compass className="h-3.5 w-3.5" aria-hidden />} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="tour-panel">
        {/* Short visible label on phones; the accessible name stays "Guided demo". */}
        Guided<span className="max-sm:sr-only"> demo</span>
        {st.startedAt ? ` ${doneCount}/8` : ''}
      </Button>
      {open && (
        <div id="tour-panel" ref={panelRef} role="region" aria-label="Guided demo" className="absolute right-0 top-10 z-40 w-[min(360px,calc(100vw-24px))] rounded-md border border-line bg-surface p-4 shadow-pop">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-ink">Guided demo</p>
              <p className="text-xs text-ink-2">Eight real actions, about three minutes. Steps tick off when you actually do them.</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-ink-3 hover:bg-sunken hover:text-ink" aria-label="Close guided demo">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          {!st.startedAt ? (
            <Button variant="primary" className="mt-2 w-full" onClick={start}>
              Start guided demo
            </Button>
          ) : (
            <>
              <ol className="mt-2 space-y-1">
                {steps.map((s, i) => (
                  <li key={s.label}>
                    <Link href={s.href} onClick={() => setOpen(false)} className={cn('flex gap-2 rounded px-2 py-1.5 hover:bg-sunken', s.done && 'opacity-80')}>
                      {s.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden />}
                      <span>
                        <span className={cn('block text-sm font-medium', s.done ? 'text-ink-2 line-through decoration-ink-3' : 'text-ink')}>
                          {i + 1}. {s.label}
                          <span className="sr-only">{s.done ? ' (done)' : ' (not done)'}</span>
                        </span>
                        <span className="block text-xs text-ink-3">{s.hint}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-2">
                <span>
                  {doneCount} of 8 done{doneCount === 8 ? ' — nice work.' : ''}
                </span>
                <button type="button" className="font-medium text-accent hover:underline" onClick={start}>
                  Restart
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
