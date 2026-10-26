import { isCompatible } from './compatibility';
import type { AllocationResult, EngineItem, EngineRequest } from './types';

export interface AllocationMetrics {
  /** Open requests in the pool. */
  open: number;
  /** Eligible (approved, available) items in the pool. */
  eligibleItems: number;
  filled: number;
  unmatched: number;
  /** filled / open (0 when nothing is open). */
  allocationRate: number;
  urgentTotal: number;
  urgentFilled: number;
  /** urgentFilled / urgentTotal (0 when there are no urgent requests). */
  urgentRate: number;
  totalMiles: number;
  avgMiles: number;
  /** Share of matches that pass every hard constraint (should always be 1). */
  compliance: number;
  /** True when no item and no request appears in two matches. */
  unique: boolean;
  ms: number;
}

export function computeMetrics(result: AllocationResult, items: EngineItem[], requests: EngineRequest[]): AllocationMetrics {
  const open = requests.filter((r) => r.open);
  const reqById = new Map(requests.map((r) => [r.id, r]));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const m = result.matches;
  const urgentTotal = open.filter((r) => r.urgency === 3).length;
  const urgentFilled = m.filter((x) => reqById.get(x.requestId)?.urgency === 3).length;
  const totalMiles = m.reduce((s, x) => s + x.miles, 0);
  let compliant = 0;
  const si = new Set<string>();
  const sr = new Set<string>();
  let unique = true;
  for (const x of m) {
    const it = itemById.get(x.itemId);
    const rq = reqById.get(x.requestId);
    if (it && rq && isCompatible(it, rq)) compliant++;
    if (si.has(x.itemId) || sr.has(x.requestId)) unique = false;
    si.add(x.itemId);
    sr.add(x.requestId);
  }
  return {
    open: open.length,
    eligibleItems: items.filter((i) => i.eligible).length,
    filled: m.length,
    unmatched: open.length - m.length,
    allocationRate: open.length ? m.length / open.length : 0,
    urgentTotal,
    urgentFilled,
    urgentRate: urgentTotal ? urgentFilled / urgentTotal : 0,
    totalMiles,
    avgMiles: m.length ? totalMiles / m.length : 0,
    compliance: m.length ? compliant / m.length : 1,
    unique,
    ms: result.ms,
  };
}

/** Basic descriptive statistics for the evidence lab. */
export interface Stats {
  n: number;
  mean: number;
  median: number;
  sd: number;
  min: number;
  max: number;
}

export function describe(values: number[]): Stats {
  const n = values.length;
  if (!n) return { n: 0, mean: 0, median: 0, sd: 0, min: 0, max: 0 };
  const sorted = values.slice().sort((a, b) => a - b);
  const mean = values.reduce((s, x) => s + x, 0) / n;
  const mid = Math.floor(n / 2);
  const median = n % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const variance = n > 1 ? values.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1) : 0;
  return { n, mean, median, sd: Math.sqrt(variance), min: sorted[0]!, max: sorted[n - 1]! };
}
