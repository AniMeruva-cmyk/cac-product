'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Card, PageHeader, Segmented } from '@/components/ui/primitives';
import { MapView, type MapPoint } from '@/components/platform/map-view';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { firstComeFirstServed, optimize, computeMetrics } from '@/lib/engine';
import { spot } from './geo-points';

type Layer = 'optimized' | 'fcfs' | 'approved';

export default function DemoMap() {
  const { snapshot, now } = useWorkspace();
  const [layer, setLayer] = useState<Layer>('optimized');
  const data = useMemo(() => {
    if (!snapshot) return null;
    const { items, requests, opts } = engineInput(snapshot, now);
    const opt = optimize(items, requests, opts);
    const fcfs = firstComeFirstServed(items, requests, opts);
    return { items, requests, opt, fcfs, optM: computeMetrics(opt, items, requests), fcfsM: computeMetrics(fcfs, items, requests) };
  }, [snapshot, now]);
  if (!snapshot || !data) return null;
  const regionOf = (kind: 'e' | 'r', id: string) => (kind === 'e' ? snapshot.equipment.find((x) => x.id === id)?.region : snapshot.requests.find((x) => x.id === id)?.region) ?? 'Charlotte';
  const points: MapPoint[] = [
    ...data.items.filter((i) => i.eligible).map((i) => { const [lng, lat] = spot(i.region, i.id); return { id: i.id, lng, lat, label: `${i.id} · ${i.type}`, detail: `${i.region} · supports ${i.weightLimit} lb`, kind: 'item' as const }; }),
    ...data.requests.filter((r) => r.open).map((r) => { const [lng, lat] = spot(r.region, r.id); return { id: r.id, lng, lat, label: `${r.id} · needs ${r.accepts.join('/')}`, detail: `${r.region} · ${['', 'routine', 'soon', 'urgent'][r.urgency]}`, kind: 'request' as const }; }),
  ];
  const pairs =
    layer === 'approved'
      ? snapshot.handoffs.filter((h) => ['approved', 'reserved', 'handed_off'].includes(h.status)).map((h) => ({ itemId: h.equipmentId, requestId: h.requestId, miles: h.miles }))
      : (layer === 'optimized' ? data.opt : data.fcfs).matches;
  const lines = pairs.map((m) => ({ id: m.itemId + m.requestId, from: spot(regionOf('e', m.itemId), m.itemId), to: spot(regionOf('r', m.requestId), m.requestId) }));
  if (layer === 'approved') snapshot.handoffs.filter((h) => ['approved', 'reserved', 'handed_off'].includes(h.status)).forEach((h) => {
    const [lng, lat] = spot(regionOf('r', h.requestId), h.requestId);
    if (!points.some((p) => p.id === h.requestId)) points.push({ id: h.requestId, lng, lat, label: `${h.requestId} (matched)`, kind: 'request' });
    const [lng2, lat2] = spot(regionOf('e', h.equipmentId), h.equipmentId);
    if (!points.some((p) => p.id === h.equipmentId)) points.push({ id: h.equipmentId, lng: lng2, lat: lat2, label: `${h.equipmentId} (set aside)`, kind: 'item' });
  });
  const m = layer === 'fcfs' ? data.fcfsM : data.optM;
  return (
    <>
      <PageHeader title="Demo map" description="Fictional equipment (teal) and requests (amber) placed around their towns; dashed lines are matches. Compare the optimizer’s plan with first-come, first-served on the same data. Distances are straight-line estimates." />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented label="Matches shown" value={layer} onChange={setLayer} options={[{ value: 'optimized', label: 'Optimizer plan' }, { value: 'fcfs', label: 'First-come plan' }, { value: 'approved', label: 'Approved handoffs' }]} />
        {layer !== 'approved' && <p role="status" className="text-sm text-ink-2">{m.filled} of {m.open} filled · {m.urgentFilled}/{m.urgentTotal} urgent · avg {m.avgMiles.toFixed(1)} mi</p>}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <MapView className="h-[520px]" label="Demo equipment and requests" points={points} lines={lines} />
        <Card>
          <h2 id="match-list-h" className="border-b border-line px-4 py-3 text-sm font-bold">{lines.length} matches</h2>
          <ul tabIndex={0} aria-labelledby="match-list-h" className="max-h-[470px] divide-y divide-line overflow-y-auto text-sm">
            {pairs.map((p) => (
              <li key={p.itemId + p.requestId} className="px-4 py-2">{p.itemId} → {p.requestId} <span className="text-ink-3">· {p.miles.toFixed(1)} mi</span></li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="mt-4 text-sm text-ink-2">Approve matches on the <Link href="/demo/matching" className="font-medium text-accent hover:underline">Matching page</Link>; they then appear under “Approved handoffs”.</p>
    </>
  );
}
