'use client';

import { useRef, useState } from 'react';
import { Download, FlaskConical, Gauge, RotateCcw } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button, Card, CardHeader, Field, Input, PageHeader, Select } from '@/components/ui/primitives';
import { CheckMark, pct, SimulatedLabel } from '@/components/status';
import { Pager, usePage } from '@/components/pager';
import { markEvidenceRun } from '@/components/guided-tour';
import { benchmark, type BenchRow } from '@/lib/engine/benchmark';
import { experimentToCsv, README_EXPERIMENT, runExperimentAsync, type ExperimentConfig, type ExperimentSummary } from '@/lib/engine/experiment';

/** Numbers printed in the original README (do not edit; used to verify reproduction). */
const PUBLISHED = { fcfsFilled: '20.60', optFilled: '21.05', fcfsUrgent: '64.8%', optUrgent: '91.8%', fcfsMiles: '13.5', optMiles: '12.2', optMore: 77, ties: 123, fcfsMore: 0 };

const URGENCY_PRESETS: Record<string, [number, number, number]> = {
  default: [60, 28, 12],
  urgentHeavy: [30, 30, 40],
  routineHeavy: [80, 15, 5],
};

export default function EvidencePage() {
  const [cfg, setCfg] = useState({ runs: '200', items: '24', requests: '32', seed0: '2026', urgency: 'default', spread: 'regional', pending: '0', mode: 'v2' });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ExperimentSummary | null>(null);
  const [repro, setRepro] = useState<ExperimentSummary | null>(null);
  const [reproBusy, setReproBusy] = useState(false);
  const [bench, setBench] = useState<BenchRow[] | null>(null);
  const [benchBusy, setBenchBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const abort = useRef<AbortController | null>(null);

  const set = (k: keyof typeof cfg, v: string) => setCfg((c) => ({ ...c, [k]: v }));
  const parseCfg = (): ExperimentConfig | null => {
    const n = (v: string, lo: number, hi: number) => {
      const x = Math.floor(Number(v));
      return Number.isFinite(x) && x >= lo && x <= hi ? x : null;
    };
    const runs = n(cfg.runs, 1, 2000);
    const items = n(cfg.items, 1, 150);
    const requests = n(cfg.requests, 1, 150);
    const seed0 = n(cfg.seed0, 0, 2 ** 31 - 1);
    const pending = Number(cfg.pending);
    if (runs == null || items == null || requests == null || seed0 == null || !(pending >= 0 && pending <= 0.9)) {
      setError('Check the inputs: scenarios 1–2000, items and requests 1–150, seed a non-negative integer, pending share 0–0.9.');
      return null;
    }
    setError(null);
    return { runs, items, requests, seed0, pendingShare: pending, urgencyWeights: URGENCY_PRESETS[cfg.urgency], spread: cfg.spread as ExperimentConfig['spread'], mode: cfg.mode as ExperimentConfig['mode'] };
  };

  const runIt = async () => {
    const c = parseCfg();
    if (!c) return;
    abort.current?.abort();
    abort.current = new AbortController();
    setBusy(true);
    setProgress(0);
    try {
      const x = await runExperimentAsync(c, (d, t) => setProgress(d / t), abort.current.signal);
      setResult(x);
      setPage(1);
      markEvidenceRun();
    } catch {
      /* aborted */
    }
    setBusy(false);
  };

  const reproduce = async () => {
    setReproBusy(true);
    const x = await runExperimentAsync({ ...README_EXPERIMENT });
    setRepro(x);
    setReproBusy(false);
    markEvidenceRun();
  };

  const download = () => {
    if (!result) return;
    const blob = new Blob([experimentToCsv(result)], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mobilityrelay-experiment-seed${result.config.seed0}-n${result.config.runs}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hist = result
    ? Object.entries(
        result.rows.reduce<Record<number, number>>((acc, r) => {
          const d = r.opt.filled - r.fcfs.filled;
          acc[d] = (acc[d] ?? 0) + 1;
          return acc;
        }, {}),
      )
        .map(([d, n]) => ({ d: Number(d), label: (Number(d) > 0 ? '+' : '') + d, n }))
        .sort((p, q) => p.d - q.d)
    : [];
  const pg = usePage(result?.rows ?? [], page, 10);

  return (
    <>
      <PageHeader title="Evidence lab" description="Run both allocation methods on many seeded, randomly generated waiting lists. Every number is computed in your browser when you press Run; the same seeds always give the same results." />
      <div className="mb-5">
        <SimulatedLabel />
      </div>

      <Card aria-labelledby="repro-h">
        <CardHeader
          id="repro-h"
          title="Reproduce the original README experiment"
          description="200 scenarios, 24 items and 32 requests each, seeds 2026–2225, using the original engine settings (legacy mode)."
          actions={
            <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" aria-hidden />} onClick={reproduce} loading={reproBusy}>
              Reproduce
            </Button>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm tabular">
            <caption className="sr-only">Published versus reproduced results</caption>
            <thead>
              <tr className="border-b border-line text-left text-[13px] text-ink-2">
                <th scope="col" className="px-4 py-2 font-medium">Average per scenario</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Published: first-come</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Published: MobilityRelay</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Reproduced</th>
                <th scope="col" className="px-4 py-2 font-medium">Match</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Requests filled (of 32)', PUBLISHED.fcfsFilled, PUBLISHED.optFilled, repro && `${repro.fcfs.meanFilled.toFixed(2)} / ${repro.opt.meanFilled.toFixed(2)}`, repro && repro.fcfs.meanFilled.toFixed(2) === PUBLISHED.fcfsFilled && repro.opt.meanFilled.toFixed(2) === PUBLISHED.optFilled],
                ['Urgent requests filled', PUBLISHED.fcfsUrgent, PUBLISHED.optUrgent, repro && `${pct(repro.fcfs.urgentRate, 1)} / ${pct(repro.opt.urgentRate, 1)}`, repro && pct(repro.fcfs.urgentRate, 1) === PUBLISHED.fcfsUrgent && pct(repro.opt.urgentRate, 1) === PUBLISHED.optUrgent],
                ['Miles per match', PUBLISHED.fcfsMiles, PUBLISHED.optMiles, repro && `${repro.fcfs.meanMiles.toFixed(1)} / ${repro.opt.meanMiles.toFixed(1)}`, repro && repro.fcfs.meanMiles.toFixed(1) === PUBLISHED.fcfsMiles && repro.opt.meanMiles.toFixed(1) === PUBLISHED.optMiles],
                ['Scenarios: more / tied / fewer', '—', `${PUBLISHED.optMore} / ${PUBLISHED.ties} / ${PUBLISHED.fcfsMore}`, repro && `${repro.optMore} / ${repro.ties} / ${repro.fcfsMore}`, repro && repro.optMore === PUBLISHED.optMore && repro.ties === PUBLISHED.ties && repro.fcfsMore === PUBLISHED.fcfsMore],
              ].map(([k, f, o, r, ok]) => (
                <tr key={k as string} className="border-b border-line last:border-0">
                  <th scope="row" className="px-4 py-2.5 text-left font-normal text-ink-2">{k}</th>
                  <td className="px-4 py-2.5 text-right">{f}</td>
                  <td className="px-4 py-2.5 text-right">{o}</td>
                  <td className="px-4 py-2.5 text-right font-bold">{r ?? '—'}</td>
                  <td className="px-4 py-2.5">{repro ? <CheckMark pass={!!ok} /> : <span className="text-ink-3">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="self-start" aria-labelledby="cfg-h">
          <CardHeader id="cfg-h" title="Configure an experiment" />
          <form
            className="grid grid-cols-2 gap-3 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              runIt();
            }}
            noValidate
          >
            <Field label="Scenarios" htmlFor="x-runs"><Input id="x-runs" type="number" min={1} max={2000} value={cfg.runs} onChange={(e) => set('runs', e.target.value)} /></Field>
            <Field label="Starting seed" htmlFor="x-seed"><Input id="x-seed" type="number" min={0} value={cfg.seed0} onChange={(e) => set('seed0', e.target.value)} /></Field>
            <Field label="Equipment items" htmlFor="x-items"><Input id="x-items" type="number" min={1} max={150} value={cfg.items} onChange={(e) => set('items', e.target.value)} /></Field>
            <Field label="Requests" htmlFor="x-reqs"><Input id="x-reqs" type="number" min={1} max={150} value={cfg.requests} onChange={(e) => set('requests', e.target.value)} /></Field>
            <Field label="Equipment scarcity" htmlFor="x-scar" className="col-span-2" hint="Sets the item count relative to requests.">
              <Select
                id="x-scar"
                value=""
                onChange={(e) => {
                  const ratio = Number(e.target.value);
                  if (ratio) set('items', String(Math.max(1, Math.round(Number(cfg.requests || 0) * ratio))));
                }}
              >
                <option value="">Choose a preset…</option>
                <option value="0.5">Severe (1 item per 2 requests)</option>
                <option value="0.75">Moderate (3 per 4, as in the README)</option>
                <option value="1">Balanced (1 per request)</option>
                <option value="1.25">Surplus (5 per 4)</option>
              </Select>
            </Field>
            <Field label="Urgency mix" htmlFor="x-urg" className="col-span-2">
              <Select id="x-urg" value={cfg.urgency} onChange={(e) => set('urgency', e.target.value)}>
                <option value="default">Default: 60% routine, 28% soon, 12% urgent</option>
                <option value="urgentHeavy">Urgent-heavy: 30 / 30 / 40</option>
                <option value="routineHeavy">Routine-heavy: 80 / 15 / 5</option>
              </Select>
            </Field>
            <Field label="Geographic spread" htmlFor="x-spread" className="col-span-2">
              <Select id="x-spread" value={cfg.spread} onChange={(e) => set('spread', e.target.value)}>
                <option value="compact">Compact: 5 central towns</option>
                <option value="regional">Regional: 12 towns (default)</option>
                <option value="wide">Wide: 12 towns, scattered up to ~12 mi</option>
              </Select>
            </Field>
            <Field label="Pending share" htmlFor="x-pend" hint="0–0.9; never matched."><Input id="x-pend" type="number" step="0.05" min={0} max={0.9} value={cfg.pending} onChange={(e) => set('pending', e.target.value)} /></Field>
            <Field label="Engine" htmlFor="x-mode">
              <Select id="x-mode" value={cfg.mode} onChange={(e) => set('mode', e.target.value)}>
                <option value="v2">v2 (current)</option>
                <option value="legacy">Legacy (original)</option>
              </Select>
            </Field>
            {error && <p className="col-span-2 text-xs font-medium text-danger" role="alert">{error}</p>}
            <div className="col-span-2 flex gap-2">
              <Button variant="primary" type="submit" loading={busy} icon={<FlaskConical className="h-4 w-4" aria-hidden />} className="flex-1">
                {busy ? `Running ${Math.round(progress * 100)}%` : 'Run experiment'}
              </Button>
              {busy && <Button variant="ghost" onClick={() => abort.current?.abort()}>Stop</Button>}
            </div>
            {busy && (
              <div className="col-span-2 h-1.5 overflow-hidden rounded bg-sunken" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Experiment progress">
                <div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} />
              </div>
            )}
          </form>
        </Card>

        <div className="min-w-0 space-y-5" aria-live="polite">
          {!result ? (
            <Card>
              <div className="px-6 py-12 text-center text-sm text-ink-2">Configure the experiment and press Run. Results, charts and a CSV export appear here.</div>
            </Card>
          ) : (
            <>
              <Card aria-labelledby="res-h">
                <CardHeader
                  id="res-h"
                  title={`Results: ${result.config.runs} scenarios, seeds ${result.config.seed0}–${result.config.seed0 + result.config.runs - 1}`}
                  description={`${result.config.items} items and ${result.config.requests} requests per scenario · ${result.config.mode} engine · simulated`}
                  actions={<Button size="sm" icon={<Download className="h-3.5 w-3.5" aria-hidden />} onClick={download}>Export CSV</Button>}
                />
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm tabular">
                    <caption className="sr-only">Aggregate experiment statistics</caption>
                    <thead>
                      <tr className="border-b border-line text-left text-[13px] text-ink-2">
                        <th scope="col" className="px-4 py-2 font-medium">Measure</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">First-come</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">MobilityRelay</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ['Requests filled, mean', result.fcfs.meanFilled.toFixed(2), result.opt.meanFilled.toFixed(2)],
                        ['Requests filled, median', result.fcfs.filled.median.toFixed(1), result.opt.filled.median.toFixed(1)],
                        ['Requests filled, std. dev.', result.fcfs.filled.sd.toFixed(2), result.opt.filled.sd.toFixed(2)],
                        ['Requests filled, min–max', `${result.fcfs.filled.min}–${result.fcfs.filled.max}`, `${result.opt.filled.min}–${result.opt.filled.max}`],
                        ['Urgent requests filled (pooled)', pct(result.fcfs.urgentRate, 1), pct(result.opt.urgentRate, 1)],
                        ['Allocation rate, mean', pct(result.fcfs.meanAllocationRate, 1), pct(result.opt.meanAllocationRate, 1)],
                        ['Miles per match, mean', result.fcfs.meanMiles.toFixed(1), result.opt.meanMiles.toFixed(1)],
                        ['Miles per match, median', result.fcfs.miles.median.toFixed(1), result.opt.miles.median.toFixed(1)],
                        ['Constraint compliance (worst scenario)', pct(result.fcfs.compliance), pct(result.opt.compliance)],
                        ['Solve time, mean', `${result.fcfs.meanMs.toFixed(2)} ms`, `${result.opt.meanMs.toFixed(2)} ms`],
                      ].map(([k, x, y]) => (
                        <tr key={k} className="border-b border-line last:border-0">
                          <th scope="row" className="px-4 py-2 text-left font-normal text-ink-2">{k}</th>
                          <td className="px-4 py-2 text-right">{x}</td>
                          <td className="px-4 py-2 text-right font-bold">{y}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="border-t border-line px-4 py-3 text-[13px] text-ink">
                  MobilityRelay filled more requests in <b>{result.optMore}</b> scenarios, tied in <b>{result.ties}</b> and filled fewer in <b>{result.fcfsMore}</b>. Per-scenario difference: mean {result.diff.mean.toFixed(2)}, median {result.diff.median}, range {result.diff.min} to {result.diff.max}.
                </p>
              </Card>
              <Card aria-labelledby="hist-h">
                <CardHeader id="hist-h" title="Extra requests filled per scenario" description="MobilityRelay minus first-come. Zero means a tie." />
                <div className="h-56 px-2 pt-3" role="img" aria-label={`Histogram of per-scenario differences: ${hist.map((h) => `${h.label}: ${h.n} scenarios`).join(', ')}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hist} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
                      <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'rgb(var(--ink-2))' }} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: 'rgb(var(--ink-2))' }} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip formatter={(v) => [`${v} scenarios`, 'Count']} labelFormatter={(l) => `Difference ${l}`} contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 6, fontSize: 13 }} />
                      <Bar dataKey="n" fill="rgb(var(--accent))" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card aria-labelledby="per-h">
                <CardHeader id="per-h" title="Per-scenario results" />
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-sm tabular">
                    <caption className="sr-only">Results for each scenario</caption>
                    <thead>
                      <tr className="border-b border-line text-left text-[13px] text-ink-2">
                        <th scope="col" className="px-4 py-2 font-medium">Seed</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">Open</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">Filled: FCFS / MR</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">Urgent: FCFS / MR / total</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">Avg miles: FCFS / MR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pg.slice.map((r) => (
                        <tr key={r.seed} className="border-b border-line last:border-0">
                          <td className="px-4 py-2 font-mono text-[13px]">{r.seed}</td>
                          <td className="px-4 py-2 text-right">{r.open}</td>
                          <td className="px-4 py-2 text-right">{r.fcfs.filled} / <b>{r.opt.filled}</b></td>
                          <td className="px-4 py-2 text-right">{r.fcfs.urgentFilled} / <b>{r.opt.urgentFilled}</b> / {r.opt.urgentTotal}</td>
                          <td className="px-4 py-2 text-right">{r.fcfs.avgMiles.toFixed(1)} / <b>{r.opt.avgMiles.toFixed(1)}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager {...pg} total={result.rows.length} onPage={setPage} />
              </Card>
            </>
          )}
        </div>
      </div>

      <Card className="mt-5" aria-labelledby="bench-h">
        <CardHeader
          id="bench-h"
          title="Solver performance on this device"
          description="Measured now, in your browser: median of 5 seeded runs per size. The Hungarian algorithm is O(n³) in the larger of the two pool sizes."
          actions={
            <Button
              variant="secondary"
              icon={<Gauge className="h-4 w-4" aria-hidden />}
              loading={benchBusy}
              onClick={() => {
                setBenchBusy(true);
                setTimeout(() => {
                  setBench(benchmark());
                  setBenchBusy(false);
                }, 30);
              }}
            >
              Run benchmark
            </Button>
          }
        />
        {bench ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm tabular">
              <caption className="sr-only">Measured solve times</caption>
              <thead>
                <tr className="border-b border-line text-left text-[13px] text-ink-2">
                  <th scope="col" className="px-4 py-2 font-medium">Items × requests</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Matrix</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Median</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Min – max</th>
                </tr>
              </thead>
              <tbody>
                {bench.map((b) => (
                  <tr key={b.matrix} className="border-b border-line last:border-0">
                    <td className="px-4 py-2">{b.items} × {b.requests}</td>
                    <td className="px-4 py-2 text-right">{b.matrix}²</td>
                    <td className="px-4 py-2 text-right font-bold">{b.medianMs.toFixed(2)} ms</td>
                    <td className="px-4 py-2 text-right text-ink-2">{b.minMs.toFixed(2)} – {b.maxMs.toFixed(2)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-4 text-sm text-ink-2">Press Run benchmark to time the solver at six pool sizes, from 10 × 15 up to 300 × 400.</p>
        )}
      </Card>
    </>
  );
}
