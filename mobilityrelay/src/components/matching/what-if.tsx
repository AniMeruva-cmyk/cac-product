'use client';

import { useMemo, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, Select, Segmented } from '@/components/ui/primitives';
import { fmtMiles } from '@/components/status';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { computeMetrics, diffAssignments, optimize, REGION_NAMES, type EngineItem, type EngineRequest, type Urgency } from '@/lib/engine';

type Variable = 'availability' | 'urgency' | 'seat' | 'region';

/**
 * What-if simulation: change ONE variable on a copy of the data, rerun the
 * optimizer, and show exactly which assignments change. Nothing is saved.
 */
export function WhatIf() {
  const { snapshot, now } = useWorkspace();
  const base = useMemo(() => engineInput(snapshot!, now), [snapshot, now]);
  const [variable, setVariable] = useState<Variable>('availability');
  const eligible = base.items.filter((i) => i.eligible);
  const open = base.requests.filter((r) => r.open);
  const seatedReqs = open.filter((r) => r.seatWidth != null);
  const [itemId, setItemId] = useState('');
  const [reqId, setReqId] = useState('');
  const [urg, setUrg] = useState<Urgency>(3);
  const [seat, setSeat] = useState('18');
  const [region, setRegion] = useState('Charlotte');
  const [result, setResult] = useState<null | ReturnType<typeof simulate>>(null);

  const targetItem = itemId || eligible[0]?.id || '';
  const targetReq = reqId || (variable === 'seat' ? seatedReqs[0]?.id : open[0]?.id) || '';

  function simulate() {
    let items: EngineItem[] = base.items.map((i) => ({ ...i }));
    let requests: EngineRequest[] = base.requests.map((r) => ({ ...r }));
    let description = '';
    if (variable === 'availability') {
      items = items.map((i) => (i.id === targetItem ? { ...i, eligible: false } : i));
      description = `${targetItem} made unavailable`;
    } else if (variable === 'urgency') {
      const before = requests.find((r) => r.id === targetReq)?.urgency;
      requests = requests.map((r) => (r.id === targetReq ? { ...r, urgency: urg } : r));
      description = `${targetReq} urgency ${before} → ${urg}`;
    } else if (variable === 'seat') {
      const before = requests.find((r) => r.id === targetReq)?.seatWidth;
      requests = requests.map((r) => (r.id === targetReq ? { ...r, seatWidth: Number(seat) } : r));
      description = `${targetReq} seat width ${before}" → ${seat}"`;
    } else {
      const before = items.find((i) => i.id === targetItem)?.region;
      items = items.map((i) => (i.id === targetItem ? { ...i, region, location: null } : i));
      description = `${targetItem} pickup region ${before} → ${region}`;
    }
    const before = optimize(base.items, base.requests, base.opts);
    const after = optimize(items, requests, base.opts);
    return {
      description,
      before: computeMetrics(before, base.items, base.requests),
      after: computeMetrics(after, items, requests),
      diff: diffAssignments(before, after),
    };
  }

  const pseud = (id: string) => snapshot!.requests.find((r) => r.id === id)?.pseudonym ?? '';
  return (
    <Card aria-labelledby="whatif-h">
      <CardHeader id="whatif-h" title="What-if simulation" description="Change one variable on a copy of today’s data and rerun the optimizer. Nothing is saved." />
      <div className="space-y-4 p-4">
        <Segmented
          label="Variable to change"
          value={variable}
          onChange={(v) => {
            setVariable(v);
            setResult(null);
          }}
          size="sm"
          options={[
            { value: 'availability', label: 'Availability' },
            { value: 'urgency', label: 'Priority' },
            { value: 'seat', label: 'Seat width' },
            { value: 'region', label: 'Pickup region' },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {(variable === 'availability' || variable === 'region') && (
            <Field label="Equipment item" htmlFor="wi-item">
              <Select id="wi-item" value={targetItem} onChange={(e) => setItemId(e.target.value)}>
                {eligible.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.id} · {i.type}
                    {i.seatWidth ? ` ${i.seatWidth}"` : ''} · {i.region}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {(variable === 'urgency' || variable === 'seat') && (
            <Field label="Request" htmlFor="wi-req">
              <Select id="wi-req" value={targetReq} onChange={(e) => setReqId(e.target.value)}>
                {(variable === 'seat' ? seatedReqs : open).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} · {pseud(r.id)} · urgency {r.urgency}
                    {r.seatWidth ? ` · ${r.seatWidth}"` : ''}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {variable === 'urgency' && (
            <Field label="New urgency" htmlFor="wi-urg">
              <Select id="wi-urg" value={urg} onChange={(e) => setUrg(Number(e.target.value) as Urgency)}>
                <option value={1}>Routine</option>
                <option value={2}>Soon</option>
                <option value={3}>Urgent</option>
              </Select>
            </Field>
          )}
          {variable === 'seat' && (
            <Field label="New seat width (in)" htmlFor="wi-seat">
              <Input id="wi-seat" type="number" min={12} max={30} value={seat} onChange={(e) => setSeat(e.target.value)} />
            </Field>
          )}
          {variable === 'region' && (
            <Field label="New pickup region" htmlFor="wi-region">
              <Select id="wi-region" value={region} onChange={(e) => setRegion(e.target.value)}>
                {REGION_NAMES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <Button variant="secondary" icon={<FlaskConical className="h-4 w-4" aria-hidden />} onClick={() => setResult(simulate())} disabled={!targetItem && !targetReq}>
          Simulate and rerun
        </Button>
        <div aria-live="polite">
          {result && (
            <div className="rounded-md border border-line">
              <p className="border-b border-line bg-sunken px-3 py-2 text-[13px] font-medium text-ink">Simulated change: {result.description}</p>
              <dl className="grid grid-cols-2 gap-3 px-3 py-3 text-sm sm:grid-cols-4">
                <Metric label="Requests filled" a={result.before.filled} b={result.after.filled} />
                <Metric label="Urgent filled" a={result.before.urgentFilled} b={result.after.urgentFilled} />
                <Metric label="Unmatched" a={result.before.unmatched} b={result.after.unmatched} />
                <Metric label="Avg distance" a={result.before.avgMiles} b={result.after.avgMiles} fmt={fmtMiles} />
              </dl>
              <div className="space-y-1 border-t border-line px-3 py-2.5 text-[13px] text-ink-2">
                {result.diff.lost.length + result.diff.gained.length + result.diff.changed.length === 0 ? (
                  <p>No assignment changes. The optimized plan is unaffected by this change.</p>
                ) : (
                  <>
                    {result.diff.gained.length > 0 && <p><span className="font-medium text-ink">Newly matched:</span> {result.diff.gained.join(', ')}</p>}
                    {result.diff.lost.length > 0 && <p><span className="font-medium text-ink">Would lose their match:</span> {result.diff.lost.join(', ')}</p>}
                    {result.diff.changed.length > 0 && (
                      <p>
                        <span className="font-medium text-ink">Different item:</span> {result.diff.changed.map((c) => `${c.requestId} (${c.from} → ${c.to})`).join(', ')}
                      </p>
                    )}
                    <p>{result.diff.unchanged} assignment(s) unchanged.</p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function Metric({ label, a, b, fmt = (v: number) => String(v) }: { label: string; a: number; b: number; fmt?: (v: number) => string }) {
  return (
    <div>
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className="tabular">
        <span className="text-ink-3">{fmt(a)}</span> <span aria-hidden>→</span>
        <span className="sr-only"> becomes </span> <span className="font-bold text-ink">{fmt(b)}</span>
      </dd>
    </div>
  );
}
