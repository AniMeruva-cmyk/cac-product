import { isCompatible } from './compatibility';
import { haversineMiles, legacyMiles, resolvePoint } from './geo';
import { hungarian } from './hungarian';
import {
  isSeated,
  LEGACY_WEIGHTS,
  type AllocationResult,
  type CostBreakdown,
  type EngineItem,
  type EngineMode,
  type EngineOptions,
  type EngineRequest,
  type MatchRecord,
  type Weights,
} from './types';

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Straight-line miles between an item's pickup point and a request's location. */
export function pairMiles(item: EngineItem, req: EngineRequest, mode: EngineMode): number {
  if (mode === 'legacy') return legacyMiles(item.region, req.region);
  return haversineMiles(resolvePoint(item.region, item.location), resolvePoint(req.region, req.location));
}

/**
 * Cost of assigning `item` to `req` (lower is better). Same formula as the
 * prototype, evaluated in the same floating-point order so results are
 * bit-identical:
 *
 *   cost = −(fill + urgencyW·urgency + waitingW·daysWaiting) + mileW·miles + seatW·|seatDiff|
 */
export function costBreakdown(
  item: EngineItem,
  req: EngineRequest,
  w: Weights,
  miles: number,
  fillReward: number = w.match,
): CostBreakdown {
  const seatDiff = isSeated(item.type) && item.seatWidth != null && req.seatWidth != null ? Math.abs(item.seatWidth - req.seatWidth) : 0;
  const total = -(fillReward + w.urgency * req.urgency + w.waiting * req.waitingDays) + w.mile * miles + w.seatInch * seatDiff;
  return {
    fillReward,
    urgencyReward: w.urgency * req.urgency,
    waitingReward: w.waiting * req.waitingDays,
    distancePenalty: w.mile * miles,
    fitPenalty: w.seatInch * seatDiff,
    total,
    miles,
    seatDiff,
  };
}

const byId = <T extends { id: string }>(a: T, b: T): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Select and order the pool the way each mode requires. */
function pool(items: EngineItem[], requests: EngineRequest[], mode: EngineMode) {
  const its = items.filter((i) => i.eligible);
  const rqs = requests.filter((r) => r.open);
  if (mode === 'v2') {
    // Canonical order: the result depends only on the data, never on the
    // order rows happened to be loaded in.
    its.sort(byId);
    rqs.sort(byId);
  }
  return { its, rqs };
}

/**
 * Smallest fill reward that guarantees "fill as many requests as possible"
 * strictly dominates every secondary term, for this specific problem.
 *
 * Any assignment with k fills costs −M·k + S, where |S| ≤ k·maxAbs ≤ m·maxAbs
 * (maxAbs = largest |secondary term| of any compatible pair, m = max possible
 * fills). Going from k to k+1 fills always lowers cost if M > 2·m·maxAbs.
 * The legacy constant (100,000) already satisfies this for the published
 * experiment sizes, so v2 only ever raises it, never lowers it.
 */
export function dominantFillReward(secondaryAbsMax: number, maxFills: number, base: number): number {
  const needed = Math.ceil(2 * maxFills * secondaryAbsMax) + 1;
  return Math.max(base, needed);
}

/**
 * Global optimal allocation via the Hungarian algorithm.
 *
 * Rows = eligible items, columns = open requests. The matrix is padded to a
 * square with zero-cost "dummy" rows/columns, and incompatible pairs also
 * cost 0, so leaving something unassigned is always possible. Because every
 * compatible pair has a large negative cost, the solver fills the maximum
 * number of requests first, then prefers urgency and waiting time, then
 * shorter trips and closer seat fit.
 */
export function optimize(items: EngineItem[], requests: EngineRequest[], opts: EngineOptions = {}): AllocationResult {
  const t0 = now();
  const mode: EngineMode = opts.mode ?? 'v2';
  const w = opts.weights ?? LEGACY_WEIGHTS;
  const vetoed = opts.vetoedPairs;
  const { its, rqs } = pool(items, requests, mode);
  const n = Math.max(its.length, rqs.length);
  const empty: AllocationResult = {
    method: 'optimized',
    mode,
    matches: [],
    unmatchedRequestIds: rqs.map((r) => r.id),
    unusedItemIds: its.map((i) => i.id),
    fillReward: w.match,
    matrixSize: n,
    ms: 0,
  };
  if (n === 0) return empty;

  // Precompute compatibility and distance once.
  const feas: boolean[][] = its.map((it) => rqs.map((rq) => isCompatible(it, rq, vetoed)));
  const dist: number[][] = its.map((it, i) => rqs.map((rq, j) => (feas[i]![j] ? pairMiles(it, rq, mode) : 0)));

  let fillReward = w.match;
  if (mode === 'v2') {
    let maxAbs = 0;
    its.forEach((it, i) =>
      rqs.forEach((rq, j) => {
        if (!feas[i]![j]) return;
        const c = costBreakdown(it, rq, w, dist[i]![j]!, 0).total; // secondary terms only
        maxAbs = Math.max(maxAbs, Math.abs(c));
      }),
    );
    fillReward = dominantFillReward(maxAbs, Math.min(its.length, rqs.length), w.match);
  }

  const cost: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) =>
      i < its.length && j < rqs.length && feas[i]![j] ? costBreakdown(its[i]!, rqs[j]!, w, dist[i]![j]!, fillReward).total : 0,
    ),
  );
  const asg = hungarian(cost);

  const matches: MatchRecord[] = [];
  const usedItems = new Set<string>();
  const usedReqs = new Set<string>();
  asg.forEach((j, i) => {
    if (i < its.length && j >= 0 && j < rqs.length && feas[i]![j]) {
      const it = its[i]!;
      const rq = rqs[j]!;
      matches.push({ itemId: it.id, requestId: rq.id, miles: dist[i]![j]!, cost: costBreakdown(it, rq, w, dist[i]![j]!, fillReward) });
      usedItems.add(it.id);
      usedReqs.add(rq.id);
    }
  });
  return {
    method: 'optimized',
    mode,
    matches,
    unmatchedRequestIds: rqs.filter((r) => !usedReqs.has(r.id)).map((r) => r.id),
    unusedItemIds: its.filter((i) => !usedItems.has(i.id)).map((i) => i.id),
    fillReward,
    matrixSize: n,
    ms: now() - t0,
  };
}

/**
 * First-come, first-served baseline (deliberately strong).
 *
 * Requests are served in arrival order (longest waiting first, ties by id).
 * Each takes the nearest compatible item that is still free (distance plus the
 * same seat-fit penalty the optimizer uses). This is how a well-run listing
 * board behaves; it never looks ahead to later requests.
 */
export function firstComeFirstServed(items: EngineItem[], requests: EngineRequest[], opts: EngineOptions = {}): AllocationResult {
  const t0 = now();
  const mode: EngineMode = opts.mode ?? 'v2';
  const w = opts.weights ?? LEGACY_WEIGHTS;
  const vetoed = opts.vetoedPairs;
  const { its: free, rqs } = pool(items, requests, mode);
  const order = rqs
    .slice()
    .sort((a, b) => b.waitingDays - a.waitingDays || (mode === 'legacy' ? String(a.id).localeCompare(String(b.id)) : byId(a, b)));
  const taken = new Set<string>();
  const matches: MatchRecord[] = [];
  const served = new Set<string>();
  for (const r of order) {
    let best: EngineItem | null = null;
    let bestKey = Infinity;
    let bestMiles = 0;
    for (const it of free) {
      if (taken.has(it.id) || !isCompatible(it, r, vetoed)) continue;
      const fit = isSeated(it.type) && it.seatWidth != null && r.seatWidth != null ? Math.abs(it.seatWidth - r.seatWidth) : 0;
      const m = pairMiles(it, r, mode);
      const key = m + w.seatInch * fit;
      if (key < bestKey) {
        bestKey = key;
        best = it;
        bestMiles = m;
      }
    }
    if (best) {
      taken.add(best.id);
      served.add(r.id);
      matches.push({ itemId: best.id, requestId: r.id, miles: bestMiles, cost: costBreakdown(best, r, w, bestMiles) });
    }
  }
  return {
    method: 'fcfs',
    mode,
    matches,
    unmatchedRequestIds: rqs.filter((r) => !served.has(r.id)).map((r) => r.id),
    unusedItemIds: free.filter((i) => !taken.has(i.id)).map((i) => i.id),
    fillReward: w.match,
    matrixSize: 0,
    ms: now() - t0,
  };
}
