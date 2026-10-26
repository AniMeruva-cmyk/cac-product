'use client';

import { useMemo, useState } from 'react';
import { Card, CardHeader, Field, Input, PageHeader } from '@/components/ui/primitives';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { computeMetrics, diffAssignments, explainUnmatched, optimize, LEGACY_WEIGHTS, type AllocationResult, type EngineItem, type EngineRequest, type Weights } from '@/lib/engine';

type W = Pick<Weights, 'urgency' | 'waiting' | 'mile' | 'seatInch'>;
const PRESETS: { name: string; why: string; w: W }[] = [
  { name: 'Original policy', why: 'The weights from the original prototype: urgency matters most, then waiting time, then travel.', w: { urgency: 120, waiting: 2, mile: 1, seatInch: 4 } },
  { name: 'Urgency above all', why: 'Urgency outweighs any difference in waiting time or distance.', w: { urgency: 1000, waiting: 1, mile: 1, seatInch: 4 } },
  { name: 'Longest wait first', why: 'Each day waited counts heavily; urgency counts less.', w: { urgency: 20, waiting: 20, mile: 1, seatInch: 4 } },
  { name: 'Shortest trips', why: 'Keeps pickups close to home; urgency and waiting matter less.', w: { urgency: 20, waiting: 1, mile: 25, seatInch: 4 } },
];

function evaluate(items: EngineItem[], requests: EngineRequest[], base: Parameters<typeof optimize>[2], w: W) {
  const opts = { ...base, weights: { ...LEGACY_WEIGHTS, ...w } };
  const r: AllocationResult = optimize(items, requests, opts);
  const m = computeMetrics(r, items, requests);
  const open = requests.filter((q) => q.open);
  const matched = new Set(r.matches.map((x) => x.requestId));
  const longWait = open.filter((q) => q.waitingDays >= 30);
  const maxMiles = r.matches.reduce((a, x) => Math.max(a, x.miles), 0);
  const unmatched = open.filter((q) => !matched.has(q.id));
  let noFit = 0;
  let taken = 0;
  for (const q of unmatched) {
    if (explainUnmatched(q.id, items, requests, r, opts).kind === 'no-compatible-item') noFit++;
    else taken++;
  }
  const urgentUnmatched = unmatched.filter((q) => q.urgency === 3).map((q) => ({ q, why: explainUnmatched(q.id, items, requests, r, opts) }));
  return { r, m, longServed: longWait.filter((q) => matched.has(q.id)).length, longTotal: longWait.length, maxMiles, noFit, taken, urgentUnmatched };
}

/**
 * Policy transparency: how the organization's priority weights change who is
 * served, on the same data. Compatibility rules are fixed and cannot be
 * weighted away, and "fill as many requests as possible" always comes first.
 */
export default function PolicyDashboard() {
  const { snapshot, now } = useWorkspace();
  const { items, requests, opts } = useMemo(() => engineInput(snapshot!, now), [snapshot, now]);
  const [custom, setCustom] = useState<W>({ urgency: 120, waiting: 2, mile: 1, seatInch: 4 });
  const rows = useMemo(() => [...PRESETS, { name: 'Your custom policy', why: 'Set below.', w: custom }].map((p) => ({ ...p, x: evaluate(items, requests, opts, p.w) })), [items, requests, opts, custom]);
  const base = rows[0]!.x;
  const changedVsBase = (r: AllocationResult) => r.matches.filter((m) => !base.r.matches.some((b) => b.itemId === m.itemId && b.requestId === m.requestId)).length;
  return (
    <>
      <PageHeader
        title="Policy and fairness"
        description="Priority weights are human policy choices, not facts. This page shows what each choice does to the same waiting list before anyone changes a setting. No policy here is presented as objectively fair or medically appropriate."
      />
      <div className="mb-8 max-w-3xl space-y-3 text-lg text-ink">
        <p className="border-l-4 border-accent pl-4"><b>Fixed for every policy:</b> safety and size rules are never broken, and the plan always helps as many people as possible. Urgency, waiting time and distance are weighted preferences that only decide <i>which</i> people are helped when several plans help the same number. That is why “People helped” is the same in every row.</p>
        <p className="pl-5 text-base text-ink-2">The engine never uses age, health conditions, or any personal characteristic; requests contain only equipment needs, urgency set by staff, waiting time and town.</p>
      </div>
      <div className="overflow-x-auto rounded-md border border-line bg-surface" tabIndex={0} role="region" aria-label="Policy comparison table">
        <table className="w-full min-w-[820px] text-base">
          <caption className="sr-only">Outcomes of each priority policy on the demo waiting list</caption>
          <thead>
            <tr className="border-b border-line text-left text-sm text-ink-2">
              <th scope="col" className="px-3 py-2 font-medium">Policy</th>
              <th scope="col" className="px-3 py-2 font-medium">People helped</th>
              <th scope="col" className="px-3 py-2 font-medium">Urgent helped</th>
              <th scope="col" className="px-3 py-2 font-medium">Waited 30+ days, helped</th>
              <th scope="col" className="px-3 py-2 font-medium">Average / longest trip</th>
              <th scope="col" className="px-3 py-2 font-medium">Equipment used</th>
              <th scope="col" className="px-3 py-2 font-medium">Still waiting</th>
              <th scope="col" className="px-3 py-2 font-medium">Different from original</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {rows.map(({ name, why, x }) => (
              <tr key={name} className="border-b border-line last:border-0 align-top">
                <th scope="row" className="px-3 py-2 text-left font-normal"><b className="text-ink">{name}</b><span className="block text-sm text-ink-2">{why}</span></th>
                <td className="px-3 py-2">{x.m.filled} of {x.m.open}</td>
                <td className="px-3 py-2">{x.m.urgentFilled} of {x.m.urgentTotal}</td>
                <td className="px-3 py-2">{x.longServed} of {x.longTotal}</td>
                <td className="px-3 py-2">{x.m.avgMiles.toFixed(1)} / {x.maxMiles.toFixed(1)} mi</td>
                <td className="px-3 py-2">{x.m.filled} of {x.m.eligibleItems}</td>
                <td className="px-3 py-2">{x.m.open - x.m.filled}</td>
                <td className="px-3 py-2">{changedVsBase(x.r)} {changedVsBase(x.r) === 1 ? "assignment" : "assignments"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Your custom policy" description="Change a weight and the table updates. Allowed ranges match what an organization can save." />
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            {(
              [
                ['urgency', 'Urgency (per level)', 1000],
                ['waiting', 'Waiting (per day)', 50],
                ['mile', 'Travel (per mile)', 50],
                ['seatInch', 'Seat difference (per inch)', 100],
              ] as const
            ).map(([k, label, max]) => (
              <Field key={k} label={`${label}: ${custom[k]}`} htmlFor={`pw-${k}`}>
                <Input id={`pw-${k}`} type="range" min={0} max={max} value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: Number(e.target.value) })} className="min-h-11 px-0" />
              </Field>
            ))}
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Who your custom policy affects" description="Compared with the original policy on the same list. The number of people helped never changes; who is helped can." />
          <WhoChanges base={base.r} custom={rows[rows.length - 1]!.x.r} requests={requests} />
        </Card>
        <Card>
          <CardHeader title="Why are urgent requests left unmatched?" description="Under the original policy, on this data." />
          <div className="space-y-2 p-4 text-base">
            <p className="text-ink">Unmatched requests: {base.noFit} have no compatible item at all; {base.taken} have compatible items that went to other people.</p>
            {base.urgentUnmatched.length === 0 ? (
              <p className="text-ink-2">Every urgent request is matched under this policy.</p>
            ) : (
              <ul className="space-y-2">
                {base.urgentUnmatched.map(({ q, why }) => (
                  <li key={q.id} className="rounded-md border border-line p-3">
                    <b>{q.id}</b> (urgent, waiting {q.waitingDays} days):{' '}
                    {why.kind === 'no-compatible-item'
                      ? `no available item meets every requirement${why.nearMisses[0] ? ` (closest: ${why.nearMisses[0].itemId}, ${why.nearMisses[0].failed.join('; ')})` : ''}.`
                      : `compatible items are assigned to ${why.holders.map((h) => h.requestId).join(', ')}; giving one here would leave someone else without equipment.`}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
      <p className="mt-4 text-sm text-ink-2">Synthetic demo data. These results describe this fictional waiting list only.</p>
    </>
  );
}

function WhoChanges({ base, custom, requests }: { base: AllocationResult; custom: AllocationResult; requests: EngineRequest[] }) {
  const d = diffAssignments(base, custom);
  const label = (id: string) => {
    const q = requests.find((x) => x.id === id);
    return q ? `${id} (${['', 'routine', 'soon', 'urgent'][q.urgency]}, waiting ${q.waitingDays} days)` : id;
  };
  if (!d.gained.length && !d.lost.length && !d.changed.length) return <p className="p-4 text-base text-ink-2">No one is affected: this policy gives the same assignments as the original.</p>;
  return (
    <div className="grid gap-4 p-4 text-base sm:grid-cols-3" aria-live="polite">
      <div>
        <p className="font-bold text-accent">Now helped ({d.gained.length})</p>
        <ul className="mt-1 space-y-1">{d.gained.map((id) => <li key={id}>{label(id)}</li>)}</ul>
      </div>
      <div>
        <p className="font-bold text-danger">No longer helped ({d.lost.length})</p>
        <ul className="mt-1 space-y-1">{d.lost.map((id) => <li key={id}>{label(id)}</li>)}</ul>
      </div>
      <div>
        <p className="font-bold text-ink">Different item ({d.changed.length})</p>
        <ul className="mt-1 space-y-1">{d.changed.map((c) => <li key={c.requestId}>{label(c.requestId)}: {c.from} → {c.to}</li>)}</ul>
      </div>
    </div>
  );
}
