'use client';

import { useEffect, useRef, useState } from 'react';
import { README_EXPERIMENT, runExperimentAsync, type ExperimentSummary } from '@/lib/engine/experiment';
import { compareMethods } from '@/lib/engine';
import { EXAMPLE_ITEMS, EXAMPLE_REQUESTS } from '@/lib/domain/example';

/**
 * Runs the published 200-scenario experiment in the visitor's browser, but only
 * when this section is about to scroll into view (and the browser is idle), so
 * it never competes with the first screen on slower phones.
 */
export function EvidencePreview() {
  const [x, setX] = useState<ExperimentSummary | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    const start = () => {
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
      idle(() => runExperimentAsync({ ...README_EXPERIMENT }).then((r) => live && setX(r)));
    };
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      start();
      return () => {
        live = false;
      };
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        start();
      }
    }, { rootMargin: '400px' });
    io.observe(el);
    return () => {
      live = false;
      io.disconnect();
    };
  }, []);
  const rows: [string, string, string][] = x
    ? [
        ['Requests filled per scenario (of 32)', x.fcfs.meanFilled.toFixed(2), x.opt.meanFilled.toFixed(2)],
        ['Urgent requests filled', (x.fcfs.urgentRate * 100).toFixed(1) + '%', (x.opt.urgentRate * 100).toFixed(1) + '%'],
        ['Average miles per match', x.fcfs.meanMiles.toFixed(1), x.opt.meanMiles.toFixed(1)],
      ]
    : [];
  return (
    <div ref={ref} className="overflow-x-auto rounded border border-line bg-surface" tabIndex={0} role="region" aria-label="Evidence summary">
      <table className="w-full text-sm tabular">
        <caption className="border-b border-line px-4 py-3 text-left text-sm text-ink-2">
          200 simulated scenarios, 24 items and 32 requests each, seeds 2026–2225. Computed in your browser just now{x ? '' : '…'}
        </caption>
        <thead>
          <tr className="border-b border-line text-left text-sm text-ink-2">
            <th scope="col" className="px-4 py-2 font-medium">Average</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">First-come</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">MobilityRelay</th>
          </tr>
        </thead>
        <tbody aria-busy={!x}>
          {x
            ? rows.map(([k, a, b]) => (
                <tr key={k} className="border-b border-line last:border-0">
                  <th scope="row" className="px-4 py-2.5 text-left font-normal text-ink-2">{k}</th>
                  <td className="px-4 py-2.5 text-right">{a}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-ink">{b}</td>
                </tr>
              ))
            : [0, 1, 2].map((i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td colSpan={3} className="px-4 py-3">
                    <div className="skeleton h-4 w-full" />
                  </td>
                </tr>
              ))}
        </tbody>
      </table>
      {x && (
        <p className="border-t border-line px-4 py-3 text-sm text-ink">
          MobilityRelay filled more requests in {x.optMore} scenarios, tied in {x.ties} and never filled fewer ({x.fcfsMore}). <span className="text-ink-2">Simulated data, not verified real-world impact.</span>
        </p>
      )}
    </div>
  );
}

export function ExampleComparison() {
  const c = compareMethods(EXAMPLE_ITEMS, EXAMPLE_REQUESTS);
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-sm">
      {[
        ['First-come fills', `${c.fcfsMetrics.filled} of ${c.fcfsMetrics.open}`, `urgent ${c.fcfsMetrics.urgentFilled}/${c.fcfsMetrics.urgentTotal}`],
        ['MobilityRelay fills', `${c.optMetrics.filled} of ${c.optMetrics.open}`, `urgent ${c.optMetrics.urgentFilled}/${c.optMetrics.urgentTotal}`],
      ].map(([k, v, sub]) => (
        <div key={k} className="bg-surface p-4">
          <dt className="text-sm text-ink-2">{k}</dt>
          <dd className="mt-1 text-2xl font-bold tabular text-ink">{v}</dd>
          <dd className="text-xs text-ink-3">{sub}, same six people</dd>
        </div>
      ))}
    </dl>
  );
}
