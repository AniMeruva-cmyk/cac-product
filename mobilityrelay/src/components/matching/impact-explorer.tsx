'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Field, Select } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { fmtMiles } from '@/components/status';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { evaluateOverride, isCompatible, type EngineItem, type EngineRequest } from '@/lib/engine';

/**
 * Assignment Impact Explorer.
 * Shows what happens to everyone else if a coordinator manually reserves a
 * particular item for a particular request instead of following the
 * globally optimized plan.
 */
export function ImpactExplorer({ requestId, itemId }: { requestId?: string; itemId?: string }) {
  const { snapshot, now, run } = useWorkspace();
  const { items, requests, opts } = useMemo(() => engineInput(snapshot!, now), [snapshot, now]);
  const req = requestId ? requests.find((r) => r.id === requestId) : undefined;
  const item = itemId ? items.find((i) => i.id === itemId) : undefined;

  // Candidate partners: compatible items for the request, or compatible requests for the item.
  const candidates = useMemo(() => {
    if (req) return items.filter((i) => i.eligible && isCompatible(i, req, opts.vetoedPairs)).map((i) => ({ id: i.id, label: labelItem(i) }));
    if (item) return requests.filter((r) => r.open && isCompatible(item, r, opts.vetoedPairs)).map((r) => ({ id: r.id, label: labelReq(r) }));
    return [];
  }, [req, item, items, requests, opts]);
  const [pick, setPick] = useState('');
  const [confirm, setConfirm] = useState(false);
  const chosen = pick || candidates[0]?.id || '';
  const pair = req ? { itemId: chosen, requestId: req.id } : item ? { itemId: item.id, requestId: chosen } : null;
  const impact = useMemo(() => (pair && chosen ? evaluateOverride(pair.itemId, pair.requestId, items, requests, opts) : null), [pair?.itemId, pair?.requestId, chosen, items, requests, opts]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!req && !item) return null;
  if (!candidates.length)
    return <p className="text-sm text-ink-2">{req ? 'No eligible item is compatible with this request, so there is nothing to override.' : 'No open request is compatible with this item.'}</p>;

  const b = impact?.baselineMetrics;
  const o = impact?.overrideMetrics;
  const reqLabel = (id: string) => {
    const r = snapshot!.requests.find((x) => x.id === id);
    return r ? `${id} (${r.pseudonym})` : id;
  };

  return (
    <div className="space-y-3">
      <Field label={req ? `Reserve which item for ${req.id}?` : `Give ${item!.id} to which request?`} htmlFor="impact-pick" hint="Only pairs that pass every hard requirement are listed.">
        <Select id="impact-pick" value={chosen} onChange={(e) => setPick(e.target.value)}>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
      </Field>
      {impact && b && o && (
        <div className="rounded-md border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">Optimized plan versus manual override</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-2">
                <th scope="col" className="px-3 py-1.5 font-medium">Measure</th>
                <th scope="col" className="px-3 py-1.5 text-right font-medium">Optimized</th>
                <th scope="col" className="px-3 py-1.5 text-right font-medium">With override</th>
              </tr>
            </thead>
            <tbody className="tabular">
              <ImpactRow label="Requests helped" a={b.filled} b={o.filled} better="up" />
              <ImpactRow label="Left unmatched" a={b.unmatched} b={o.unmatched} better="down" />
              <ImpactRow label="Urgent requests filled" a={b.urgentFilled} b={o.urgentFilled} better="up" />
              <ImpactRow label="Average distance" a={b.avgMiles} b={o.avgMiles} better="down" fmt={fmtMiles} />
            </tbody>
          </table>
          <div className="space-y-1.5 border-t border-line px-3 py-2.5 text-[13px]">
            {impact.displacedOnlyOption.length > 0 && (
              <p className="flex gap-1.5 font-medium text-danger">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  This would take the only compatible item from {impact.displacedOnlyOption.map(reqLabel).join(', ')}.
                </span>
              </p>
            )}
            {impact.displaced.length > 0 ? (
              <p className="text-ink">
                <span className="font-medium">Would lose their match:</span> {impact.displaced.map(reqLabel).join(', ')}
              </p>
            ) : (
              <p className="text-ink-2">Nobody who is matched in the optimized plan would lose their match.</p>
            )}
            {impact.newlyMatched.length > 0 && (
              <p className="text-ink-2">
                <span className="font-medium text-ink">Newly matched:</span> {impact.newlyMatched.map(reqLabel).join(', ')}
              </p>
            )}
            {impact.reassigned.length > 0 && <p className="text-ink-2">{impact.reassigned.length} other request(s) would receive a different item.</p>}
          </div>
        </div>
      )}
      {impact?.feasible && pair && (
        <>
          <Button variant="secondary" className="w-full" onClick={() => setConfirm(true)}>
            Approve this manual assignment
          </Button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={`Manually assign ${pair.itemId} to ${pair.requestId}?`}
            description={
              impact.delta.filled < 0 || impact.displaced.length
                ? `This override helps ${-impact.delta.filled} fewer request(s) than the optimized plan${impact.displaced.length ? ` and removes the match for ${impact.displaced.join(', ')}` : ''}. It is recorded as a manual override in the audit trail.`
                : 'This matches the optimized plan’s outcome. It is recorded as a manual override in the audit trail.'
            }
            confirmLabel="Approve override"
            requireReason
            reasonLabel="Reason for the override"
            onConfirm={async (reason) => !!(await run({ type: 'override.approve', equipmentId: pair.itemId, requestId: pair.requestId, reason }))}
          />
        </>
      )}
    </div>
  );
}

function ImpactRow({ label, a, b, better, fmt = (v: number) => String(v) }: { label: string; a: number; b: number; better: 'up' | 'down'; fmt?: (v: number) => string }) {
  const d = b - a;
  const worse = better === 'up' ? d < -1e-9 : d > 1e-9;
  const improved = better === 'up' ? d > 1e-9 : d < -1e-9;
  return (
    <tr className="border-b border-line last:border-0">
      <th scope="row" className="px-3 py-1.5 text-left font-normal text-ink-2">
        {label}
      </th>
      <td className="px-3 py-1.5 text-right">{fmt(a)}</td>
      <td className={`px-3 py-1.5 text-right font-bold ${worse ? 'text-danger' : improved ? 'text-accent' : 'text-ink'}`}>
        {fmt(b)}
        {worse && <span className="sr-only"> (worse)</span>}
        {improved && <span className="sr-only"> (better)</span>}
      </td>
    </tr>
  );
}

export const labelItem = (i: EngineItem) => `${i.id} · ${i.type}${i.seatWidth ? ` ${i.seatWidth}"` : ''} · ${i.weightLimit} lb · ${i.region}`;
export const labelReq = (r: EngineRequest) => `${r.id} · ${['', 'Routine', 'Soon', 'Urgent'][r.urgency]} · ${r.waitingDays} d waiting · ${r.region}`;
