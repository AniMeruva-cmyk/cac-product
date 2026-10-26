'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Segmented, cn } from '@/components/ui/primitives';
import { EXAMPLE_ITEMS, EXAMPLE_REQUESTS } from '@/lib/domain/example';
import { computeMetrics, firstComeFirstServed, optimize } from '@/lib/engine';

/**
 * Interactive preview: the same five items and six people, assigned two ways.
 * Both results are computed live by the real engine.
 */
export function HeroBoard() {
  const [mode, setMode] = useState<'fcfs' | 'opt'>('fcfs');
  const res = useMemo(() => ({ fcfs: firstComeFirstServed(EXAMPLE_ITEMS, EXAMPLE_REQUESTS), opt: optimize(EXAMPLE_ITEMS, EXAMPLE_REQUESTS) }), []);
  const cur = res[mode];
  const m = computeMetrics(cur, EXAMPLE_ITEMS, EXAMPLE_REQUESTS);
  const byReq = new Map(cur.matches.map((x) => [x.requestId, x.itemId]));
  const usedItems = new Set(cur.matches.map((x) => x.itemId));

  const box = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [stacked, setStacked] = useState(false);
  const draw = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const B = el.getBoundingClientRect();
    const st = B.width < 520;
    setStacked(st);
    if (st) return setPaths([]);
    const out: string[] = [];
    for (const mt of cur.matches) {
      const a = el.querySelector(`[data-node="${mt.itemId}"]`)?.getBoundingClientRect();
      const b = el.querySelector(`[data-node="${mt.requestId}"]`)?.getBoundingClientRect();
      if (!a || !b) continue;
      const x1 = a.right - B.left, y1 = a.top + a.height / 2 - B.top, x2 = b.left - B.left, y2 = b.top + b.height / 2 - B.top, mx = (x1 + x2) / 2;
      out.push(`M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`);
    }
    setPaths(out);
  }, [cur]);
  useLayoutEffect(draw, [draw]);
  useEffect(() => {
    const ro = new ResizeObserver(draw);
    if (box.current) ro.observe(box.current);
    document.fonts?.ready.then(draw);
    return () => ro.disconnect();
  }, [draw]);

  const color = mode === 'opt' ? 'rgb(var(--accent))' : 'rgb(var(--ink-3))';
  const fcfsSet = new Set(res.fcfs.matches.map((x) => x.requestId));
  const newlyServed = EXAMPLE_REQUESTS.filter((r) => res.opt.matches.some((x) => x.requestId === r.id) && !fcfsSet.has(r.id));
  return (
    <div className="rounded-lg border border-line bg-surface p-4 shadow-card sm:p-5" aria-labelledby="board-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Allocation method"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'fcfs', label: 'First come, first served' },
            { value: 'opt', label: 'MobilityRelay' },
          ]}
        />
        <p className="text-base text-ink-2" aria-live="polite">
          <b className="text-2xl text-ink tabular">
            {m.filled} of {m.open}
          </b>{' '}
          people get equipment
          {m.urgentTotal ? ` · urgent: ${m.urgentFilled} of ${m.urgentTotal}` : ''}
        </p>
      </div>
      <h2 id="board-title" className="sr-only">
        Same five donated items, two ways of assigning them
      </h2>
      <div ref={box} className={cn('relative grid gap-3', stacked ? 'grid-cols-1' : 'grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-x-14')}>
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          {paths.map((d, i) => (
            <g key={i}>
              <path d={d} fill="none" stroke={color} strokeWidth="2.25" />
            </g>
          ))}
        </svg>
        <div>
          <h3 className="mb-2 text-base font-bold text-ink">Donated equipment</h3>
          <ul className="space-y-2">
            {EXAMPLE_ITEMS.map((it) => (
              <li key={it.id} data-node={it.id} className={cn('rounded border-2 px-3 py-2 text-base', usedItems.has(it.id) ? 'border-line bg-bg' : 'border-dashed border-line bg-surface')}>
                <span className="font-bold text-ink">{it.label}</span>
                <span className="block text-sm text-ink-2">
                  Holds up to {it.weightLimit} lb · {it.region}
                  {!usedItems.has(it.id) ? ' · not used' : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-base font-bold text-ink">People waiting, longest wait first</h3>
          <ul className="space-y-2">
            {EXAMPLE_REQUESTS.map((r) => {
              const got = byReq.get(r.id);
              return (
                <li key={r.id} data-node={r.id} className={cn('rounded border-2 px-3 py-2 text-base', got ? 'border-accent/50 bg-accent-soft/50' : 'border-danger/50 bg-danger-soft/60')}>
                  <span className="font-bold text-ink">{r.who}</span> <span className="text-ink-2">{r.note.startsWith('needs') ? r.note : `needs ${r.note}`}</span>
                  {r.urgency === 3 && <span className="ml-1.5 rounded bg-danger-soft px-1.5 text-sm font-bold text-danger">Urgent</span>}
                  <span className="block text-sm text-ink-2">
                    {got ? `✓ Gets: ${EXAMPLE_ITEMS.find((i) => i.id === got)?.label}` : '✗ Nothing left that fits'} · waited {r.waitingDays} days
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <p className="mt-4 rounded-md bg-sunken p-3 text-base text-ink" aria-live="polite">
        {mode === 'fcfs'
          ? 'First come, first served gives each person the first item that fits, in line order. Early requests take items that were the only fit for someone later in line.'
          : `Looking at the whole waiting list at once, the same equipment reaches ${newlyServed.map((r) => r.who + (r.urgency === 3 ? ' (urgent)' : '')).join(' and ') || 'one more person'} too: the people at the front still get something that fits.`}
      </p>
      <p className="mt-2 text-sm text-ink-2">Fictional example, computed live by the same matching code the service uses.</p>
    </div>
  );
}
