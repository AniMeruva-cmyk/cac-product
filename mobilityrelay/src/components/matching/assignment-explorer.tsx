'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Badge, Field, Select } from '@/components/ui/primitives';
import { ImpactExplorer } from '@/components/matching/impact-explorer';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { checkCompatibility, optimize, pairDistance } from '@/lib/engine';

/**
 * Pick one donated item and see, for every open request that accepts its type,
 * whether the pair is allowed and exactly which rule fails if not. Then try a
 * different assignment and see who else is affected (Impact Explorer).
 * Everything is computed by the real engine on the (fictional) workspace data.
 */
export function AssignmentExplorer() {
  const { snapshot, now } = useWorkspace();
  const { items, requests, opts } = useMemo(() => engineInput(snapshot!, now), [snapshot, now]);
  const plan = useMemo(() => optimize(items, requests, opts), [items, requests, opts]);
  const eligible = items.filter((i) => i.eligible);
  const [sel, setSel] = useState('');
  const itemId = sel || eligible[0]?.id || '';
  const item = items.find((i) => i.id === itemId);
  const holder = plan.matches.find((m) => m.itemId === itemId)?.requestId;
  const rows = useMemo(() => {
    if (!item) return [];
    return requests
      .filter((r) => r.open && r.accepts.includes(item.type))
      .map((r) => {
        const pd = pairDistance(item, r, opts);
        const miles = pd.miles;
        const rep = checkCompatibility(item, r, opts.vetoedPairs, miles, pd.estimated);
        return { r, ok: rep.compatible, failed: rep.checks.filter((c) => !c.pass), miles, estimated: pd.estimated, gets: plan.matches.find((m) => m.requestId === r.id)?.itemId };
      })
      .sort((a, b) => Number(b.ok) - Number(a.ok) || b.r.urgency - a.r.urgency);
  }, [item, requests, opts, plan]);
  const pseud = (id: string) => snapshot!.requests.find((x) => x.id === id)?.pseudonym ?? id;
  if (!item) return <p className="text-base text-ink-2">No approved equipment is available.</p>;
  const notType = requests.filter((r) => r.open && !r.accepts.includes(item.type)).length;
  return (
    <div className="space-y-4">
      <Field label="Choose a donated item" htmlFor="ax-item">
        <Select id="ax-item" value={itemId} onChange={(e) => setSel(e.target.value)}>
          {eligible.map((i) => (
            <option key={i.id} value={i.id}>
              {i.id} · {i.type}
              {i.seatWidth ? ` ${i.seatWidth}"` : ''} · holds {i.weightLimit} lb · {i.region}
            </option>
          ))}
        </Select>
      </Field>
      <p className="rounded-md bg-accent-soft p-3 text-base text-ink" role="status">
        In the optimized plan, <b>{item.id}</b> goes to {holder ? <b>{holder} ({pseud(holder)})</b> : <b>nobody</b>}. {rows.filter((x) => x.ok).length} of {rows.length} people who accept a {item.type.toLowerCase()} could use it; {notType} other open requests want a different type.
      </p>
      <ul className="grid gap-2 md:grid-cols-2" aria-label={`Requests that accept a ${item.type}`}>
        {rows.map(({ r, ok, failed, miles, estimated, gets }) => (
          <li key={r.id} className={`rounded-md border-2 p-3 text-base ${ok ? 'border-accent/50 bg-surface' : 'border-line bg-sunken'}`}>
            <p className="flex flex-wrap items-center gap-2">
              {ok ? <CheckCircle2 className="h-5 w-5 text-accent" aria-hidden /> : <XCircle className="h-5 w-5 text-danger" aria-hidden />}
              <b className="text-ink">
                {r.id} ({pseud(r.id)})
              </b>
              <span className="sr-only">{ok ? 'Allowed' : 'Not allowed'}</span>
              {r.urgency === 3 && <Badge tone="danger">Urgent</Badge>}
              {r.id === holder && <Badge tone="accent">Gets this item in the plan</Badge>}
            </p>
            <p className="mt-1 text-sm text-ink-2">
              Waiting {r.waitingDays} days · about {miles.toFixed(1)} mi ({estimated ? 'straight-line estimate' : 'by road'}) · {gets ? (gets === item.id ? 'matched to this item' : `matched to ${gets}`) : 'not matched'}
            </p>
            {!ok && (
              <ul className="mt-1 text-sm font-medium text-danger">
                {failed.map((c) => (
                  <li key={c.key}>✗ {c.label}: {c.detail}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <div className="rounded-md border border-line bg-surface p-4">
        <h3 className="text-lg font-bold text-ink">Try a different assignment</h3>
        <p className="mb-3 text-base text-ink-2">Only allowed pairs can be chosen. The table shows how everyone else is affected compared with the optimized plan.</p>
        <ImpactExplorer key={item.id} itemId={item.id} />
      </div>
    </div>
  );
}
