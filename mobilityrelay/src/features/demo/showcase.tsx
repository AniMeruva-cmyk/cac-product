'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Checkbox, Field, Input, PageHeader, Select, cn } from '@/components/ui/primitives';
import { AssignmentExplorer } from '@/components/matching/assignment-explorer';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { EXAMPLE_ITEMS, EXAMPLE_REQUESTS } from '@/lib/domain/example';
import {
  checkCompatibility, computeMetrics, costBreakdown, pairDistance, explainUnmatched, firstComeFirstServed, generateScenario, isCompatible, nearestGreedy, optimize,
  LEGACY_WEIGHTS, type AllocationResult, type EngineItem, type EngineRequest,
} from '@/lib/engine';
import { benchmark, type BenchRow } from '@/lib/engine/benchmark';

const SCENES = [
  { id: 'd1', title: 'The problem, and the fix', caption: 'Five donated items, six people. First come, first served helps four. Looking at the whole waiting list helps five, including the urgent request.' },
  { id: 'd3', title: 'Safety rules in action', caption: 'Change one person’s requirement and watch the optimizer respect it. Hard rules are never traded away.' },
  { id: 'd4', title: 'Every decision is explainable', caption: 'See why each person can or cannot use an item, and what a manual override would cost everyone else.' },
  { id: 'd6', title: 'The real workflow', caption: 'Inspect, verify, match, approve, reserve, hand off: each step is a real action in the demo workspace.' },
  { id: 'd5', title: 'Evidence', caption: '200 seeded scenarios, a brute-force optimality check and timing, all computed now in this browser.' },
  { id: 'd2', title: 'Geography', caption: 'How far equipment travels under each method, on the demo organization’s data.' },
] as const;

export default function Showcase() {
  const [i, setI] = useState(0);
  const [all, setAll] = useState(false);
  const scene = SCENES[i]!;
  const body: Record<string, React.ReactNode> = {
    d1: <Demo1 />,
    d2: <Demo2 />,
    d3: <Demo3 />,
    d4: (
      <section id="d4" aria-labelledby="d4-h" className="scroll-mt-24">
        <h2 id="d4-h" className="mb-2 text-xl font-bold">Every decision is explainable</h2>
        <p className="mb-3 max-w-3xl text-base text-ink-2">Pick a donated item. See who could use it, exactly which rule rules out everyone else, and what happens to the rest of the waiting list if a coordinator overrides the optimizer.</p>
        <AssignmentExplorer />
      </section>
    ),
    d5: <Demo5 />,
    d6: <Demo6 />,
  };
  return (
    <>
      <PageHeader title="Judge showcase" description="Six short scenes showing what MobilityRelay does and how we know it works. Everything runs in your browser on fictional data; every number is computed live by the real code." />
      <nav aria-label="Scenes" className="mb-8">
        <ol className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3 xl:grid-cols-6">
          {SCENES.map((s2, k) => {
            const cur = !all && k === i;
            const done = !all && k < i;
            return (
              <li key={s2.id}>
                <button
                  type="button"
                  onClick={() => { setAll(false); setI(k); }}
                  aria-current={cur ? 'step' : undefined}
                  className={cn(
                    'flex h-full min-h-12 w-full items-start gap-2 border-t-4 pt-2 text-left text-base transition-colors hover:text-ink',
                    cur ? 'border-accent font-bold text-ink' : done ? 'border-accent/40 text-ink-2' : 'border-line text-ink-2',
                  )}
                >
                  <span className={cn('font-mono tabular', cur && 'text-accent')}>{k + 1}.</span>
                  <span>{s2.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <button type="button" onClick={() => setAll(!all)} aria-pressed={all} className="link mt-3 inline-flex min-h-11 items-center text-base">
          {all ? 'Show one scene at a time' : 'Show all scenes'}
        </button>
      </nav>
      {!all && (
        <div className="mb-6" aria-live="polite">
          <p className="text-base font-bold text-accent">Scene {i + 1} of {SCENES.length}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-ink">{scene.title}</p>
          <p className="mt-2 max-w-3xl text-lg text-ink-2">{scene.caption}</p>
        </div>
      )}
      <div className="space-y-8">{all ? SCENES.map((s2) => <div key={s2.id}>{body[s2.id]}</div>) : body[scene.id]}</div>
      {!all && (
        <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-line pt-4">
          <Button size="lg" disabled={i === 0} onClick={() => { setI(i - 1); window.scrollTo({ top: 0 }); }}>
            {i > 0 ? `Previous: ${SCENES[i - 1]!.title}` : 'Previous'}
          </Button>
          <Button variant="primary" size="lg" disabled={i === SCENES.length - 1} onClick={() => { setI(i + 1); window.scrollTo({ top: 0 }); }}>
            {i < SCENES.length - 1 ? `Next: ${SCENES[i + 1]!.title}` : 'Next'}
          </Button>
        </div>
      )}
    </>
  );
}

/* ---------- 1: animated first-come vs optimized on the six-person example ---------- */
function Demo1() {
  const fcfs = useMemo(() => firstComeFirstServed(EXAMPLE_ITEMS, EXAMPLE_REQUESTS), []);
  const opt = useMemo(() => optimize(EXAMPLE_ITEMS, EXAMPLE_REQUESTS), []);
  const order = useMemo(() => [...EXAMPLE_REQUESTS].sort((a, b) => b.waitingDays - a.waitingDays), []);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = order.length + 1;
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!playing) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    timer.current = setInterval(() => setStep((s) => (s + 1 >= total ? (setPlaying(false), total - 1) : s + 1)), reduce ? 200 : 1100);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [playing, total]);
  const shown = order.slice(0, Math.min(step, order.length));
  const showOpt = step >= order.length;
  const label = (id: string) => EXAMPLE_ITEMS.find((i) => i.id === id)?.label ?? id;
  const fcfsFor = (rid: string) => fcfs.matches.find((m) => m.requestId === rid);
  const optFor = (rid: string) => opt.matches.find((m) => m.requestId === rid);
  return (
    <Card id="d1" aria-labelledby="d1-h" className="scroll-mt-24">
      <CardHeader id="d1-h" title="1. First-come vs optimized" description="Five donated items, six people. First-come gives each person the first fitting item in line order; the optimizer looks at everyone at once." />
      <div className="p-4">
        <div className="mb-3 flex flex-wrap gap-2">
          <Button variant="primary" size="sm" onClick={() => { if (step >= total - 1) setStep(0); setPlaying(!playing); }}>{playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{playing ? 'Pause' : 'Play'}</Button>
          <Button size="sm" onClick={() => setStep((s) => Math.min(total - 1, s + 1))}>Next step</Button>
          <Button size="sm" variant="ghost" onClick={() => { setPlaying(false); setStep(0); }}><RotateCcw className="h-4 w-4" aria-hidden /> Restart</Button>
        </div>
        <p role="status" aria-live="polite" className="mb-3 text-sm text-ink-2">
          {step === 0 ? 'Press Play. First-come serves people in the order they asked.' : showOpt ? `First-come placed ${fcfs.matches.length} of 6. The optimizer places ${opt.matches.length} of 6, using the same items.` : `First-come, step ${step}: ${order[step - 1]!.who} is served.`}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="border-b border-line text-left text-ink-2"><th className="py-2 pr-3 font-medium">Person (in line order)</th><th className="py-2 pr-3 font-medium">Needs</th><th className="py-2 pr-3 font-medium">First-come gives</th><th className="py-2 font-medium">Optimizer gives</th></tr></thead>
            <tbody>
              {order.map((r) => {
                const f = shown.includes(r) ? fcfsFor(r.id) : undefined;
                const o = showOpt ? optFor(r.id) : undefined;
                return (
                  <tr key={r.id} className="border-b border-line">
                    <td className="py-2 pr-3"><b>{r.who}</b> <span className="text-ink-3">· {['', 'routine', 'soon', 'urgent'][r.urgency]} · waited {r.waitingDays} d</span></td>
                    <td className="py-2 pr-3 text-ink-2">{r.note}</td>
                    <td className="py-2 pr-3">{shown.includes(r) ? (f ? label(f.itemId) : <Badge tone="danger">nothing left that fits</Badge>) : <span className="text-ink-3">…</span>}</td>
                    <td className="py-2">{showOpt ? (o ? <span className="font-medium text-accent">{label(o.itemId)}</span> : <Badge tone="warn">no fit</Badge>) : <span className="text-ink-3">…</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

/* ---------- 2: geography ---------- */
function Demo2() {
  const { snapshot, now } = useWorkspace();
  const r = useMemo(() => {
    if (!snapshot) return null;
    const { items, requests, opts } = engineInput(snapshot, now);
    const m = (x: AllocationResult) => computeMetrics(x, items, requests);
    return { fcfs: m(firstComeFirstServed(items, requests, opts)), near: m(nearestGreedy(items, requests, opts)), opt: m(optimize(items, requests, opts)) };
  }, [snapshot, now]);
  if (!r) return null;
  const rows: [string, typeof r.opt][] = [['First-come, first-served', r.fcfs], ['Nearest available item (greedy)', r.near], ['MobilityRelay optimizer', r.opt]];
  return (
    <Card id="d2" aria-labelledby="d2-h" className="scroll-mt-24">
      <CardHeader id="d2-h" title="2. Geography" description="On the demo organization’s current data: how many people each method serves, and how far equipment travels. Straight-line miles between town centres." actions={<Link href="/demo/map" className="text-sm font-medium text-accent hover:underline">Open the map</Link>} />
      <div className="overflow-x-auto p-4">
        <table className="w-full min-w-[480px] text-sm">
          <thead><tr className="border-b border-line text-left text-ink-2"><th className="py-2 font-medium">Method</th><th className="py-2 font-medium">People served</th><th className="py-2 font-medium">Urgent served</th><th className="py-2 font-medium">Avg miles</th></tr></thead>
          <tbody>{rows.map(([k, m]) => <tr key={k} className="border-b border-line"><td className="py-2">{k}</td><td className="py-2 tabular">{m.filled} / {m.open}</td><td className="py-2 tabular">{m.urgentFilled} / {m.urgentTotal}</td><td className="py-2 tabular">{m.avgMiles.toFixed(1)}</td></tr>)}</tbody>
        </table>
        <p className="mt-2 text-xs text-ink-3">Nearest-greedy minimizes each trip but can strand people; the optimizer serves the most people first, then shortens travel among plans that do.</p>
      </div>
    </Card>
  );
}

/* ---------- 3: change one requirement ---------- */
function Demo3() {
  const { snapshot, now } = useWorkspace();
  const base = useMemo(() => (snapshot ? engineInput(snapshot, now) : null), [snapshot, now]);
  const open = base?.requests.filter((r) => r.open) ?? [];
  const [rid, setRid] = useState('');
  const [travel, setTravel] = useState(0);
  const [delivery, setDelivery] = useState(false);
  const [door, setDoor] = useState('');
  const target = rid || open[0]?.id || '';
  const res = useMemo(() => {
    if (!base || !target) return null;
    const requests: EngineRequest[] = base.requests.map((r) =>
      r.id === target ? { ...r, maxTravelMiles: travel > 0 ? travel : undefined, needsDelivery: delivery || undefined, maxOverallWidth: door ? Number(door) : undefined } : r,
    );
    const before = optimize(base.items, base.requests, base.opts);
    const after = optimize(base.items, requests, base.opts);
    const b = before.matches.find((m) => m.requestId === target);
    const a = after.matches.find((m) => m.requestId === target);
    const changed = after.matches.filter((m) => !before.matches.some((x) => x.itemId === m.itemId && x.requestId === m.requestId)).length;
    const why = !a ? explainUnmatched(target, base.items, requests, after, base.opts) : null;
    return { b, a, changed, why, req: requests.find((r) => r.id === target)! };
  }, [base, target, travel, delivery, door]);
  if (!base) return null;
  return (
    <Card id="d3" aria-labelledby="d3-h" className="scroll-mt-24">
      <CardHeader id="d3-h" title="3. Change one requirement" description="Add a real-world constraint to one person’s request and re-run the optimizer on a copy. Requirements are hard rules: an item whose measurement is unknown cannot satisfy one." />
      <div className="grid gap-4 p-4 md:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-3">
          <Field label="Request" htmlFor="d3-r"><Select id="d3-r" value={target} onChange={(e) => setRid(e.target.value)}>{open.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.accepts.join('/')} · {r.region}</option>)}</Select></Field>
          <Field label={`Can travel at most: ${travel > 0 ? travel + ' mi' : 'no limit'}`} htmlFor="d3-t"><input id="d3-t" type="range" min={0} max={40} step={1} value={travel} disabled={delivery} onChange={(e) => setTravel(Number(e.target.value))} className="w-full accent-[var(--accent)]" /></Field>
          <Checkbox label="Needs delivery" checked={delivery} onChange={setDelivery} />
          <Field label="Narrowest doorway (in)" htmlFor="d3-d" optional><Input id="d3-d" type="number" value={door} onChange={(e) => setDoor(e.target.value)} /></Field>
        </div>
        {res && (
          <div className="space-y-2 text-sm" role="status" aria-live="polite">
            <p><b>Before:</b> {res.b ? `${res.b.itemId} (${res.b.miles.toFixed(1)} mi)` : 'not matched'}</p>
            <p><b>After:</b> {res.a ? `${res.a.itemId} (${res.a.miles.toFixed(1)} mi)` : 'not matched'}</p>
            <p className="text-ink-2">{res.changed} assignment{res.changed === 1 ? '' : 's'} changed across the whole plan.</p>
            {res.why?.kind === 'no-compatible-item' && (
              <div className="rounded bg-sunken p-3">
                <p className="font-medium">Why not: no available item meets every requirement.</p>
                <ul className="mt-1 list-disc pl-5 text-ink-2">{res.why.nearMisses.map((n) => <li key={n.itemId}>{n.itemId}: {n.failed.join('; ')}</li>)}</ul>
              </div>
            )}
            {res.why?.kind === 'compatible-items-assigned' && <p className="rounded bg-sunken p-3">Compatible items exist but serve others: {res.why.holders.map((h) => `${h.itemId} → ${h.requestId}`).join(', ')}.</p>}
            {res.a && (() => {
              const item = base.items.find((i) => i.id === res.a!.itemId)!;
              const c = checkCompatibility(item, res.req);
              return <ul className="mt-1 text-xs text-ink-2">{c.checks.map((k) => <li key={k.key}>{k.pass ? '✓' : '✗'} {k.detail}</li>)}</ul>;
            })()}
          </div>
        )}
      </div>
    </Card>
  );
}

/* ---------- 5: evidence (methods + brute-force check) and speed ---------- */
const secondary = (i: EngineItem, r: EngineRequest) => costBreakdown(i, r, LEGACY_WEIGHTS, pairDistance(i, r, { mode: 'v2' }).miles, 0).total;

/** Enumerate every plan; best = most people served, then lowest secondary cost. */
function bruteBest(items: EngineItem[], reqs: EngineRequest[]): [number, number] {
  const el = items.filter((i) => i.eligible);
  let best: [number, number] = [0, 0];
  const used = new Set<string>();
  const rec = (k: number, fills: number, cost: number) => {
    if (k === reqs.length) {
      if (fills > best[0] || (fills === best[0] && cost < best[1] - 1e-9)) best = [fills, cost];
      return;
    }
    rec(k + 1, fills, cost);
    const r = reqs[k]!;
    if (!r.open) return;
    for (const i of el) {
      if (used.has(i.id) || !isCompatible(i, r)) continue;
      used.add(i.id);
      rec(k + 1, fills + 1, cost + secondary(i, r));
      used.delete(i.id);
    }
  };
  rec(0, 0, 0);
  return best;
}

function Demo5() {
  const [res, setRes] = useState<null | { n: number; rows: { k: string; filled: number; urgent: number; miles: number }[]; bfAgree: number; bfN: number }>(null);
  const [bench, setBench] = useState<BenchRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    setTimeout(() => {
      const n = 200;
      const acc = { fcfs: [0, 0, 0], near: [0, 0, 0], opt: [0, 0, 0] } as Record<string, number[]>;
      for (let s = 0; s < n; s++) {
        const sc = generateScenario(2026 + s, { items: 24, requests: 32 });
        const add = (k: string, r: AllocationResult) => { const m = computeMetrics(r, sc.items, sc.requests); acc[k]![0]! += m.filled; acc[k]![1]! += m.urgentRate; acc[k]![2]! += m.avgMiles; };
        add('fcfs', firstComeFirstServed(sc.items, sc.requests));
        add('near', nearestGreedy(sc.items, sc.requests));
        add('opt', optimize(sc.items, sc.requests));
      }
      let agree = 0;
      const bfN = 100;
      for (let s = 0; s < bfN; s++) {
        const sc = generateScenario(9000 + s, { items: 5, requests: 6 });
        const o = optimize(sc.items, sc.requests, { mode: 'v2' });
        const oc = o.matches.reduce((t, m) => t + secondary(sc.items.find((i) => i.id === m.itemId)!, sc.requests.find((r) => r.id === m.requestId)!), 0);
        const [bf, bc] = bruteBest(sc.items, sc.requests);
        if (o.matches.length === bf && Math.abs(oc - bc) < 1e-6) agree++;
      }
      const lab: Record<string, string> = { fcfs: 'First-come', near: 'Nearest-greedy', opt: 'Optimizer' };
      setRes({ n, bfAgree: agree, bfN, rows: Object.entries(acc).map(([k, v]) => ({ k: lab[k]!, filled: v[0]! / n, urgent: v[1]! / n, miles: v[2]! / n })) });
      setBench(benchmark([[10, 15], [50, 70], [100, 140], [200, 280]], 3));
      setBusy(false);
    }, 30);
  };
  return (
    <Card id="d5" aria-labelledby="d5-h" className="scroll-mt-24">
      <CardHeader id="d5-h" title="5. Evidence and speed" description="200 random seeded scenarios (24 items, 32 requests), a brute-force optimality check, and timing on this device." actions={<Link href="/demo/evidence" className="text-sm font-medium text-accent hover:underline">Full evidence lab</Link>} />
      <div className="space-y-4 p-4">
        <Button variant="primary" onClick={run} loading={busy}>{res ? 'Run again' : 'Run the experiment'}</Button>
        {res && (
          <div role="status" className="space-y-3">
            <table className="w-full max-w-xl text-sm">
              <thead><tr className="border-b border-line text-left text-ink-2"><th className="py-1.5 font-medium">Method</th><th className="py-1.5 font-medium">Avg served</th><th className="py-1.5 font-medium">Urgent served</th><th className="py-1.5 font-medium">Avg miles</th></tr></thead>
              <tbody>{res.rows.map((r) => <tr key={r.k} className="border-b border-line"><td className="py-1.5">{r.k}</td><td className="tabular">{r.filled.toFixed(2)}</td><td className="tabular">{(r.urgent * 100).toFixed(1)}%</td><td className="tabular">{r.miles.toFixed(1)}</td></tr>)}</tbody>
            </table>
            <p className="text-sm"><b>Brute-force check:</b> the optimizer’s plan had the best possible score in {res.bfAgree} of {res.bfN} small scenarios where every possible plan was enumerated.</p>
          </div>
        )}
        {bench && (
          <table className="w-full max-w-xl text-sm">
            <thead><tr className="border-b border-line text-left text-ink-2"><th className="py-1.5 font-medium">Items × requests</th><th className="py-1.5 font-medium">Median time</th></tr></thead>
            <tbody>{bench.map((b) => <tr key={b.items} className="border-b border-line"><td className="py-1.5">{b.items} × {b.requests}</td><td className="tabular">{b.medianMs.toFixed(1)} ms</td></tr>)}</tbody>
          </table>
        )}
        <p className="text-xs text-ink-3">Simulated data, not field results. MobilityRelay has not yet been piloted with a real organization.</p>
      </div>
    </Card>
  );
}

/* ---------- 6: end-to-end ---------- */
function Demo6() {
  const { snapshot } = useWorkspace();
  const s = snapshot;
  const has = (...t: string[]) => !!s?.audit.some((a) => a.at > s.seededAt && t.includes(a.action));
  const steps = [
    { t: 'Donate a fictional item as a donor', href: '/demo/donor', done: has('equipment.created') },
    { t: 'Request equipment as a requester', href: '/demo/recipient', done: has('request.created') },
    { t: 'Inspect the donation (coordinator)', href: '/demo/inventory', done: has('equipment.approved', 'equipment.rejected') },
    { t: 'Verify the request (coordinator)', href: '/demo/requests', done: has('request.verified') },
    { t: 'Run the optimizer and read the explanations', href: '/demo/matching', done: !!s?.matchRuns.some((r) => r.at > s.seededAt) },
    { t: 'Approve a proposed match', href: '/demo/matching', done: has('handoff.approved', 'handoff.override') },
    { t: 'Reserve it and record the handoff', href: '/demo/handoffs', done: has('handoff.handed_off', 'handoff.completed') },
    { t: 'Check the audit log and dashboard', href: '/demo/audit' },
  ];
  return (
    <Card id="d6" aria-labelledby="d6-h" className="scroll-mt-24">
      <CardHeader id="d6-h" title="6. The full workflow" description="Walk one donation and one request from submission to handoff. Each step is a real action in the demo workspace, checked off from the audit log." />
      <ol className="space-y-2 p-4 text-sm">
        {steps.map((x, i) => (
          <li key={x.t} className="flex items-center gap-3">
            <span className={x.done ? 'flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-ink' : 'flex h-6 w-6 items-center justify-center rounded-full border border-line text-xs text-ink-3'}>{x.done ? '✓' : i + 1}</span>
            <Link href={x.href} className="font-medium text-ink hover:text-accent hover:underline">{x.t}</Link>
            {x.done && <span className="sr-only">(done)</span>}
          </li>
        ))}
      </ol>
    </Card>
  );
}
