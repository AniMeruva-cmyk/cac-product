import { firstComeFirstServed, optimize } from './allocate';
import { computeMetrics, describe, type Stats } from './metrics';
import { generateScenario, type ScenarioConfig } from './simulate';
import type { EngineMode } from './types';

export interface ExperimentConfig extends ScenarioConfig {
  runs: number;
  seed0: number;
  mode: EngineMode;
}

/** The exact experiment published in the original README. */
export const README_EXPERIMENT: Readonly<ExperimentConfig> = Object.freeze({
  runs: 200,
  seed0: 2026,
  items: 24,
  requests: 32,
  pendingShare: 0,
  mode: 'legacy' as const,
});

export interface MethodRow {
  filled: number;
  urgentFilled: number;
  urgentTotal: number;
  avgMiles: number;
  allocationRate: number;
  compliance: number;
  ms: number;
}
export interface ScenarioRow {
  seed: number;
  open: number;
  eligibleItems: number;
  fcfs: MethodRow;
  opt: MethodRow;
}

export interface MethodSummary {
  meanFilled: number;
  urgentFilled: number;
  urgentTotal: number;
  /** Pooled: total urgent filled / total urgent requests (same as the prototype). */
  urgentRate: number;
  /** Mean of per-scenario average miles per match (same as the prototype). */
  meanMiles: number;
  meanAllocationRate: number;
  meanMs: number;
  filled: Stats;
  miles: Stats;
  compliance: number;
}

export interface ExperimentSummary {
  config: ExperimentConfig;
  rows: ScenarioRow[];
  fcfs: MethodSummary;
  opt: MethodSummary;
  optMore: number;
  ties: number;
  fcfsMore: number;
  /** Per-scenario (opt − fcfs) filled. */
  diff: Stats;
}

function row(m: ReturnType<typeof computeMetrics>): MethodRow {
  return {
    filled: m.filled,
    urgentFilled: m.urgentFilled,
    urgentTotal: m.urgentTotal,
    avgMiles: m.avgMiles,
    allocationRate: m.allocationRate,
    compliance: m.compliance,
    ms: m.ms,
  };
}

export function runScenario(seed: number, cfg: ExperimentConfig): ScenarioRow {
  const { items, requests } = generateScenario(seed, cfg);
  const a = computeMetrics(firstComeFirstServed(items, requests, { mode: cfg.mode }), items, requests);
  const b = computeMetrics(optimize(items, requests, { mode: cfg.mode }), items, requests);
  return { seed, open: a.open, eligibleItems: a.eligibleItems, fcfs: row(a), opt: row(b) };
}

function summarize(rows: ScenarioRow[], key: 'fcfs' | 'opt'): MethodSummary {
  const xs = rows.map((r) => r[key]);
  const n = xs.length || 1;
  const urgentFilled = xs.reduce((s, x) => s + x.urgentFilled, 0);
  const urgentTotal = xs.reduce((s, x) => s + x.urgentTotal, 0);
  return {
    meanFilled: xs.reduce((s, x) => s + x.filled, 0) / n,
    urgentFilled,
    urgentTotal,
    urgentRate: urgentTotal ? urgentFilled / urgentTotal : 0,
    meanMiles: xs.reduce((s, x) => s + x.avgMiles, 0) / n,
    meanAllocationRate: xs.reduce((s, x) => s + x.allocationRate, 0) / n,
    meanMs: xs.reduce((s, x) => s + x.ms, 0) / n,
    filled: describe(xs.map((x) => x.filled)),
    miles: describe(xs.map((x) => x.avgMiles)),
    compliance: xs.length ? Math.min(...xs.map((x) => x.compliance)) : 1,
  };
}

export function summarizeExperiment(config: ExperimentConfig, rows: ScenarioRow[]): ExperimentSummary {
  let optMore = 0;
  let ties = 0;
  let fcfsMore = 0;
  for (const r of rows) {
    if (r.opt.filled > r.fcfs.filled) optMore++;
    else if (r.opt.filled === r.fcfs.filled) ties++;
    else fcfsMore++;
  }
  return {
    config,
    rows,
    fcfs: summarize(rows, 'fcfs'),
    opt: summarize(rows, 'opt'),
    optMore,
    ties,
    fcfsMore,
    diff: describe(rows.map((r) => r.opt.filled - r.fcfs.filled)),
  };
}

export function runExperiment(cfg: ExperimentConfig): ExperimentSummary {
  const rows: ScenarioRow[] = [];
  for (let k = 0; k < cfg.runs; k++) rows.push(runScenario(cfg.seed0 + k, cfg));
  return summarizeExperiment(cfg, rows);
}

/** Same as runExperiment but yields to the browser between chunks so the UI stays responsive. */
export async function runExperimentAsync(
  cfg: ExperimentConfig,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ExperimentSummary> {
  const rows: ScenarioRow[] = [];
  const chunk = 25;
  for (let k = 0; k < cfg.runs; k += chunk) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const end = Math.min(cfg.runs, k + chunk);
    for (let s = k; s < end; s++) rows.push(runScenario(cfg.seed0 + s, cfg));
    onProgress?.(end, cfg.runs);
    await new Promise((res) => setTimeout(res, 0));
  }
  return summarizeExperiment(cfg, rows);
}

export function experimentToCsv(x: ExperimentSummary): string {
  const head = [
    'seed', 'open_requests', 'eligible_items',
    'fcfs_filled', 'opt_filled', 'fcfs_urgent_filled', 'opt_urgent_filled', 'urgent_total',
    'fcfs_avg_miles', 'opt_avg_miles', 'fcfs_ms', 'opt_ms',
  ];
  const lines = [
    `# MobilityRelay evidence lab export. SIMULATED DATA — not verified real-world impact.`,
    `# runs=${x.config.runs} seed0=${x.config.seed0} items=${x.config.items} requests=${x.config.requests} mode=${x.config.mode} spread=${x.config.spread ?? 'regional'} pendingShare=${x.config.pendingShare ?? 0} urgencyWeights=${(x.config.urgencyWeights ?? [60, 28, 12]).join('/')}`,
    head.join(','),
  ];
  for (const r of x.rows) {
    lines.push(
      [
        r.seed, r.open, r.eligibleItems,
        r.fcfs.filled, r.opt.filled, r.fcfs.urgentFilled, r.opt.urgentFilled, r.opt.urgentTotal,
        r.fcfs.avgMiles.toFixed(3), r.opt.avgMiles.toFixed(3), r.fcfs.ms.toFixed(3), r.opt.ms.toFixed(3),
      ].join(','),
    );
  }
  return lines.join('\n') + '\n';
}
