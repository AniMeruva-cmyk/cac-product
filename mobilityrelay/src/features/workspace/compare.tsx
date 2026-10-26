'use client';

import { useMemo, useState } from 'react';
import { Badge, Card, CardHeader, PageHeader, Segmented } from '@/components/ui/primitives';
import { GroupedBars, SERIES } from '@/components/charts';
import { fmtMiles, pct, UrgencyBadge } from '@/components/status';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { EXAMPLE_ITEMS, EXAMPLE_REQUESTS } from '@/lib/domain/example';
import { compareMethods, type EngineItem, type EngineRequest } from '@/lib/engine';

export default function ComparePage() {
  const { snapshot, now } = useWorkspace();
  const [dataset, setDataset] = useState<'current' | 'example'>('current');
  const [onlyDiff, setOnlyDiff] = useState<'diff' | 'all'>('diff');

  const { items, requests, opts, labelReq } = useMemo(() => {
    if (dataset === 'example') {
      return { items: EXAMPLE_ITEMS as EngineItem[], requests: EXAMPLE_REQUESTS as EngineRequest[], opts: { mode: 'v2' as const }, labelReq: (id: string) => EXAMPLE_REQUESTS.find((r) => r.id === id)?.who ?? '' };
    }
    const x = engineInput(snapshot!, now);
    return { ...x, labelReq: (id: string) => snapshot!.requests.find((r) => r.id === id)?.pseudonym ?? '' };
  }, [dataset, snapshot, now]);
  const c = useMemo(() => compareMethods(items, requests, opts), [items, requests, opts]);
  const a = c.fcfsMetrics;
  const b = c.optMetrics;
  const itemById = new Map(items.map((i) => [i.id, i]));
  const fcfsBy = new Map(c.fcfs.matches.map((m) => [m.requestId, m]));
  const optBy = new Map(c.opt.matches.map((m) => [m.requestId, m]));
  const rows = requests
    .filter((r) => r.open)
    .sort((x, y) => y.urgency - x.urgency || y.waitingDays - x.waitingDays)
    .map((r) => ({ r, f: fcfsBy.get(r.id), o: optBy.get(r.id) }))
    .filter((x) => onlyDiff === 'all' || x.f?.itemId !== x.o?.itemId);

  const chart = [
    { name: 'Requests filled', 'First-come': a.filled, MobilityRelay: b.filled },
    { name: 'Urgent filled', 'First-come': a.urgentFilled, MobilityRelay: b.urgentFilled },
    { name: 'Left unmatched', 'First-come': a.unmatched, MobilityRelay: b.unmatched },
  ];
  const itemLabel = (id?: string) => {
    if (!id) return null;
    const i = itemById.get(id);
    return i ? `${id} · ${i.type}${i.seatWidth ? ` ${i.seatWidth}"` : ''}` : id;
  };

  return (
    <>
      <PageHeader
        title="Compare allocation methods"
        description="Both methods run on exactly the same input. First-come, first-served serves requests in arrival order, each taking the nearest compatible item still free. MobilityRelay solves the whole assignment at once."
        actions={
          <Segmented
            label="Dataset"
            value={dataset}
            onChange={setDataset}
            options={[
              { value: 'current', label: 'Current workspace data' },
              { value: 'example', label: 'Six-person example' },
            ]}
          />
        }
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card aria-labelledby="m-h">
          <CardHeader id="m-h" title="Outcomes" description={`${b.eligibleItems} eligible items, ${b.open} open requests.`} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Outcome measures for both methods</caption>
              <thead>
                <tr className="border-b border-line text-left text-[13px] text-ink-2">
                  <th scope="col" className="px-4 py-2 font-medium">Measure</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">First-come</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">MobilityRelay</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {[
                  ['Requests filled', a.filled, b.filled, 'up'],
                  ['Urgent requests served', `${a.urgentFilled} / ${a.urgentTotal}`, `${b.urgentFilled} / ${b.urgentTotal}`, b.urgentFilled > a.urgentFilled ? 'win' : ''],
                  ['Unmatched requests', a.unmatched, b.unmatched, 'down'],
                  ['Total travel (straight-line)', fmtMiles(a.totalMiles), fmtMiles(b.totalMiles), ''],
                  ['Average distance per match', fmtMiles(a.avgMiles), fmtMiles(b.avgMiles), b.avgMiles < a.avgMiles - 1e-9 ? 'win' : ''],
                  ['Overall allocation rate', pct(a.allocationRate, 1), pct(b.allocationRate, 1), b.allocationRate > a.allocationRate ? 'win' : ''],
                  ['Compatibility compliance', pct(a.compliance), pct(b.compliance), ''],
                  ['Compute time', `${a.ms.toFixed(2)} ms`, `${b.ms.toFixed(2)} ms`, ''],
                ].map(([k, x, y, w]) => {
                  const win = w === 'win' || (w === 'up' && Number(y) > Number(x)) || (w === 'down' && Number(y) < Number(x));
                  return (
                    <tr key={k as string} className="border-b border-line last:border-0">
                      <th scope="row" className="px-4 py-2.5 text-left font-normal text-ink-2">{k}</th>
                      <td className="px-4 py-2.5 text-right">{x}</td>
                      <td className="px-4 py-2.5 text-right font-bold">
                        {y}
                        {win && <span className="ml-1.5 text-xs font-medium text-accent">better</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card aria-labelledby="c-h">
          <CardHeader id="c-h" title="At a glance" />
          <div className="px-2 pt-3">
            <GroupedBars
              data={chart}
              label={`Bar chart. Requests filled: first-come ${a.filled}, MobilityRelay ${b.filled}. Urgent filled: ${a.urgentFilled} versus ${b.urgentFilled}. Unmatched: ${a.unmatched} versus ${b.unmatched}.`}
              keys={[
                { key: 'First-come', name: 'First-come, first-served', color: SERIES.fcfs },
                { key: 'MobilityRelay', name: 'MobilityRelay', color: SERIES.opt },
              ]}
            />
          </div>
          <p className="border-t border-line px-4 py-2.5 text-[13px] text-ink-2">
            {b.filled > a.filled
              ? `On this data MobilityRelay fills ${b.filled - a.filled} more request${b.filled - a.filled === 1 ? '' : 's'} with the same equipment.`
              : b.urgentFilled > a.urgentFilled
                ? `Both fill ${b.filled}; MobilityRelay serves ${b.urgentFilled - a.urgentFilled} more urgent request(s).`
                : 'On this data both methods reach the same number of fills.'}{' '}
            {c.diff.changed.length + c.diff.gained.length + c.diff.lost.length} request(s) get a different outcome.
          </p>
        </Card>
      </div>

      <Card className="mt-5" aria-labelledby="a-h">
        <CardHeader
          id="a-h"
          title="Assignments, request by request"
          description="Inspect the actual assignments each method produced. Sorted by urgency, then waiting time."
          actions={
            <Segmented
              label="Rows"
              size="sm"
              value={onlyDiff}
              onChange={setOnlyDiff}
              options={[
                { value: 'diff', label: 'Only differences' },
                { value: 'all', label: 'All requests' },
              ]}
            />
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Assignment per request under each method</caption>
            <thead>
              <tr className="border-b border-line text-left text-[13px] text-ink-2">
                <th scope="col" className="px-4 py-2 font-medium">Request</th>
                <th scope="col" className="px-4 py-2 font-medium">Urgency</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Waiting</th>
                <th scope="col" className="px-4 py-2 font-medium">First-come gives</th>
                <th scope="col" className="px-4 py-2 font-medium">MobilityRelay gives</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-ink-2">Both methods produce identical assignments.</td>
                </tr>
              )}
              {rows.map(({ r, f, o }) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2.5">
                    <span className="font-mono text-[13px] text-ink-2">{r.id}</span> <span className="font-medium">{labelReq(r.id)}</span>
                  </td>
                  <td className="px-4 py-2.5"><UrgencyBadge u={r.urgency} /></td>
                  <td className="px-4 py-2.5 text-right tabular text-ink-2">{r.waitingDays} d</td>
                  <td className="px-4 py-2.5">{f ? <span>{itemLabel(f.itemId)} <span className="text-xs text-ink-3">{fmtMiles(f.miles)}</span></span> : <Badge tone="danger">Not filled</Badge>}</td>
                  <td className="px-4 py-2.5">{o ? <span className="font-medium">{itemLabel(o.itemId)} <span className="text-xs font-normal text-ink-3">{fmtMiles(o.miles)}</span></span> : <Badge tone="danger">Not filled</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Card aria-labelledby="s1">
          <CardHeader id="s1" title="First-come, first-served" level={3} />
          <div className="space-y-2 px-4 py-3 text-[13px] text-ink-2">
            <p><span className="font-medium text-ink">Strengths:</span> simple to explain; rewards waiting; requires no software; each person’s outcome depends only on who asked earlier.</p>
            <p><span className="font-medium text-ink">Limitations:</span> never looks ahead, so an early request can take the only item that fits someone later, even when the early request had other options. Urgency is ignored unless staff intervene manually.</p>
          </div>
        </Card>
        <Card aria-labelledby="s2">
          <CardHeader id="s2" title="MobilityRelay global optimization" level={3} />
          <div className="space-y-2 px-4 py-3 text-[13px] text-ink-2">
            <p><span className="font-medium text-ink">Strengths:</span> provably fills the maximum possible number of requests, then prioritizes urgency and waiting time, then shorter trips and closer seat fit. Every decision is explainable.</p>
            <p><span className="font-medium text-ink">Limitations:</span> the priority weights are policy choices, not objective fairness; an individual may wait longer than under first-come so that more people are served overall; distance is straight-line, not drive time; results depend on accurate data entry.</p>
          </div>
        </Card>
      </div>
    </>
  );
}
