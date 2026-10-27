'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Segmented, cn } from '@/components/ui/primitives';
import { EXAMPLE_ITEMS, EXAMPLE_REQUESTS } from '@/lib/domain/example';
import { computeMetrics, firstComeFirstServed, optimize } from '@/lib/engine';
import { useLang, useT, useTf } from '@/lib/i18n';

/**
 * Interactive preview: the same five items and six people, assigned two ways.
 * Both results are computed live by the real engine.
 */
export function HeroBoard() {
  const t = useT();
  const tf = useTf();
  const es = useLang().lang === 'es';
  const itemLabel = (it: (typeof EXAMPLE_ITEMS)[number]) => (es ? it.labelEs : it.label);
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
    <div aria-labelledby="board-title">
      <div className="mb-8 grid gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-2" aria-hidden>
        {(
          [
            ['fcfs', t('board.fcfs'), computeMetrics(res.fcfs, EXAMPLE_ITEMS, EXAMPLE_REQUESTS)],
            ['opt', 'MobilityRelay', computeMetrics(res.opt, EXAMPLE_ITEMS, EXAMPLE_REQUESTS)],
          ] as const
        ).map(([k, label, mm]) => (
          <div key={k} className={cn('px-5 py-4 transition-colors', mode === k ? 'bg-surface' : 'bg-bg')}>
            <p className={cn('text-base font-bold', k === 'opt' ? 'text-accent' : 'text-ink-2')}>{label}</p>
            <p className="mt-1 text-ink">
              <span className={cn('text-5xl font-extrabold tabular tracking-tight', k === 'opt' ? 'text-accent' : 'text-ink')}>{mm.filled}</span>
              <span className="text-xl text-ink-2">{tf('board.helped', { n: mm.open })}</span>
            </p>
            <p className="mt-1 text-base text-ink-2">{mm.urgentTotal ? tf('board.urgent', { a: mm.urgentFilled, b: mm.urgentTotal }) : '\u00a0'}</p>
          </div>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label={t('board.method')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'fcfs', label: t('board.fcfs') },
            { value: 'opt', label: 'MobilityRelay' },
          ]}
        />
        <p className="text-base text-ink-2" aria-live="polite">
          {tf('board.showing', { a: m.filled, b: m.open })}
        </p>
      </div>
      <h2 id="board-title" className="sr-only">
        {t('board.title')}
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
          <h3 className="mb-2 text-base font-bold text-ink">{t('board.items')}</h3>
          <ul className="space-y-2">
            {EXAMPLE_ITEMS.map((it) => (
              <li key={it.id} data-node={it.id} className={cn('rounded border px-3 py-2 text-base transition-colors', usedItems.has(it.id) ? 'border-line bg-surface' : 'border-dashed border-line bg-bg text-ink-2')}>
                <span className="font-bold text-ink">{itemLabel(it)}</span>
                <span className="block text-base text-ink-2">
                  {tf('board.holds', { lb: it.weightLimit, town: it.region })}
                  {!usedItems.has(it.id) ? t('board.unused') : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-base font-bold text-ink">{t('board.people')}</h3>
          <ul className="space-y-2">
            {EXAMPLE_REQUESTS.map((r) => {
              const got = byReq.get(r.id);
              return (
                <li key={r.id} data-node={r.id} className={cn('rounded border border-l-4 bg-surface px-3 py-2 text-base transition-colors', got ? 'border-line border-l-accent' : 'border-danger/40 border-l-danger bg-danger-soft/40')}>
                  <span className="font-bold text-ink">{r.who}</span> <span className="text-ink-2">{es ? (r.noteEs.startsWith('necesita') ? r.noteEs : tf('board.needs', { x: r.noteEs })) : r.note.startsWith('needs') ? r.note : tf('board.needs', { x: r.note })}</span>
                  {r.urgency === 3 && <span className="ml-1.5 rounded bg-danger-soft px-1.5 text-sm font-bold text-danger">{t('board.urgentTag')}</span>}
                  <span className="block text-base text-ink-2">
                    {got ? tf('board.gets', { item: itemLabel(EXAMPLE_ITEMS.find((i) => i.id === got)!) }) : t('board.nothing')}
                    {tf('board.waited', { n: r.waitingDays })}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <p className="mt-6 max-w-3xl border-l-4 border-accent pl-4 text-lg text-ink" aria-live="polite">
        {mode === 'fcfs'
          ? t('board.fcfsExplain')
          : tf('board.optExplain', { who: newlyServed.map((r) => r.who + (r.urgency === 3 ? t('board.urgentSuffix') : '')).join(t('board.and')) || t('board.oneMore') })}
      </p>
      <p className="mt-2 text-base text-ink-2">{t('board.note')}</p>
    </div>
  );
}
