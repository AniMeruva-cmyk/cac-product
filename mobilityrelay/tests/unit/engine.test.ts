import { describe, expect, it } from 'vitest';
import {
  checkCompatibility,
  compareMethods,
  computeMetrics,
  costBreakdown,
  dominantFillReward,
  evaluateOverride,
  explainMatch,
  explainUnmatched,
  firstComeFirstServed,
  generateScenario,
  isCompatible,
  LEGACY_WEIGHTS,
  optimize,
  pairKey,
  pairMiles,
  rng,
  runExperiment,
  type EngineItem,
  type EngineRequest,
  type Weights,
} from '@/lib/engine';

const item = (o: Partial<EngineItem> & { id: string }): EngineItem => ({ type: 'Walker', seatWidth: null, weightLimit: 300, region: 'Charlotte', eligible: true, ...o });
const req = (o: Partial<EngineRequest> & { id: string }): EngineRequest => ({ accepts: ['Walker'], seatWidth: null, weight: 180, urgency: 1, waitingDays: 0, region: 'Charlotte', open: true, ...o });

describe('compatibility', () => {
  const chair = item({ id: 'C', type: 'Manual wheelchair', seatWidth: 18, weightLimit: 300 });
  const chairReq = req({ id: 'R', accepts: ['Manual wheelchair'], seatWidth: 18 });

  it('accepts a pair that meets every requirement', () => expect(isCompatible(chair, chairReq)).toBe(true));
  it('rejects pending / unavailable equipment', () => expect(isCompatible({ ...chair, eligible: false }, chairReq)).toBe(false));
  it('rejects closed or unverified requests', () => expect(isCompatible(chair, { ...chairReq, open: false })).toBe(false));
  it('rejects a type the request does not accept', () => expect(isCompatible(chair, { ...chairReq, accepts: ['Transport chair'] })).toBe(false));
  it('accepts weight exactly at the limit', () => expect(isCompatible(chair, { ...chairReq, weight: 300 })).toBe(true));
  it('rejects weight over the limit', () => expect(isCompatible(chair, { ...chairReq, weight: 301 })).toBe(false));
  it('accepts seat width exactly 1 inch off', () => {
    expect(isCompatible(chair, { ...chairReq, seatWidth: 17 })).toBe(true);
    expect(isCompatible(chair, { ...chairReq, seatWidth: 19 })).toBe(true);
  });
  it('rejects seat width more than 1 inch off', () => {
    expect(isCompatible(chair, { ...chairReq, seatWidth: 16 })).toBe(false);
    expect(isCompatible(chair, { ...chairReq, seatWidth: 20 })).toBe(false);
  });
  it('rejects seated equipment when a seat width is missing', () => {
    expect(isCompatible(chair, { ...chairReq, seatWidth: null })).toBe(false);
    expect(isCompatible({ ...chair, seatWidth: null }, chairReq)).toBe(false);
  });
  it('ignores seat width for non-seated equipment', () => expect(isCompatible(item({ id: 'W' }), req({ id: 'Q', seatWidth: 30 }))).toBe(true));
  it('respects coordinator vetoes', () => expect(isCompatible(chair, chairReq, new Set([pairKey('C', 'R')]))).toBe(false));
  it('reports every failing check by name', () => {
    const r = checkCompatibility({ ...chair, eligible: false }, { ...chairReq, weight: 400, seatWidth: 22 });
    expect(r.compatible).toBe(false);
    expect(r.checks.filter((c) => !c.pass).map((c) => c.key).sort()).toEqual(['eligible', 'seat', 'weight']);
  });
});

describe('cost function', () => {
  it('uses the documented legacy formula', () => {
    const it0 = item({ id: 'C', type: 'Manual wheelchair', seatWidth: 18 });
    const rq = req({ id: 'R', accepts: ['Manual wheelchair'], seatWidth: 17, urgency: 3, waitingDays: 10 });
    const c = costBreakdown(it0, rq, LEGACY_WEIGHTS, 5);
    expect(c.total).toBe(-(100000 + 120 * 3 + 2 * 10) + 5 + 4 * 1);
    expect(c.seatDiff).toBe(1);
  });
});

/** Exhaustive search over every partial matching: returns best (max fills, then min secondary cost). */
function bruteForce(items: EngineItem[], requests: EngineRequest[], w: Weights) {
  const its = items.filter((i) => i.eligible);
  const rqs = requests.filter((r) => r.open);
  let bestFills = -1;
  let bestSecondary = Infinity;
  const used = new Set<number>();
  const rec = (i: number, fills: number, sec: number) => {
    if (i === its.length) {
      if (fills > bestFills || (fills === bestFills && sec < bestSecondary - 1e-9)) { bestFills = fills; bestSecondary = sec; }
      return;
    }
    rec(i + 1, fills, sec);
    rqs.forEach((rq, j) => {
      if (used.has(j) || !isCompatible(its[i]!, rq)) return;
      used.add(j);
      rec(i + 1, fills + 1, sec + costBreakdown(its[i]!, rq, w, pairMiles(its[i]!, rq, 'v2'), 0).total);
      used.delete(j);
    });
  };
  rec(0, 0, 0);
  return { fills: bestFills, secondary: bestSecondary };
}

describe('optimize()', () => {
  it('handles empty input', () => {
    const r = optimize([], []);
    expect(r.matches).toEqual([]);
    expect(firstComeFirstServed([], []).matches).toEqual([]);
  });

  it('handles items but no requests, and requests but no items', () => {
    expect(optimize([item({ id: 'A' })], []).unusedItemIds).toEqual(['A']);
    expect(optimize([], [req({ id: 'R' })]).unmatchedRequestIds).toEqual(['R']);
  });

  it('returns no matches when nothing is compatible', () => {
    const r = optimize([item({ id: 'A', weightLimit: 100 })], [req({ id: 'R', weight: 200 }), req({ id: 'S', accepts: ['Rollator'] })]);
    expect(r.matches).toHaveLength(0);
    expect(r.unmatchedRequestIds).toEqual(['R', 'S']);
  });

  it('never matches ineligible items or closed requests', () => {
    const r = optimize([item({ id: 'A', eligible: false }), item({ id: 'B' })], [req({ id: 'R' }), req({ id: 'S', open: false })]);
    expect(r.matches.map((m) => [m.itemId, m.requestId])).toEqual([['B', 'R']]);
  });

  it('beats first-come-first-served in the classic "only fit" case', () => {
    // Early request R1 can use either chair; later request R2 can only use chair A.
    const items = [item({ id: 'A', type: 'Manual wheelchair', seatWidth: 17 }), item({ id: 'B', type: 'Manual wheelchair', seatWidth: 19 })];
    const requests = [
      req({ id: 'R1', accepts: ['Manual wheelchair'], seatWidth: 18, waitingDays: 30 }),
      req({ id: 'R2', accepts: ['Manual wheelchair'], seatWidth: 16, waitingDays: 5, urgency: 3 }),
    ];
    // FCFS: R1 takes the nearest/closest-fit chair; both fit equally (1"), so it takes A first → R2 unmatched.
    const f = firstComeFirstServed(items, requests);
    const o = optimize(items, requests);
    expect(f.matches).toHaveLength(1);
    expect(o.matches).toHaveLength(2);
    expect(o.matches.find((m) => m.requestId === 'R2')?.itemId).toBe('A');
  });

  it('is lexicographically optimal (max fills, then min secondary cost) vs brute force on 400 random small problems', () => {
    let bad = 0;
    for (let s = 0; s < 400; s++) {
      const r = rng(5000 + s);
      const sc = generateScenario(5000 + s, { items: 1 + Math.floor(r() * 6), requests: 1 + Math.floor(r() * 6), pendingShare: 0.15 });
      const res = optimize(sc.items, sc.requests);
      const bf = bruteForce(sc.items, sc.requests, LEGACY_WEIGHTS);
      const sec = res.matches.reduce((t, m) => t + (m.cost.total + m.cost.fillReward), 0);
      if (res.matches.length !== bf.fills || Math.abs(sec - bf.secondary) > 1e-6) bad++;
    }
    expect(bad).toBe(0);
  });

  it('keeps "fill the most requests" first even with weights where the legacy constant fails (v2 adaptive fill reward)', () => {
    const weak: Weights = { match: 0, urgency: 0, waiting: 0, mile: 1, seatInch: 4 }; // a "minimise travel only" policy with no fill reward
    let v2Bad = 0;
    let legacyBad = 0;
    for (let s = 0; s < 300; s++) {
      const r = rng(9000 + s);
      const sc = generateScenario(9000 + s, { items: 2 + Math.floor(r() * 5), requests: 2 + Math.floor(r() * 5) });
      const bf = bruteForce(sc.items, sc.requests, weak);
      // bruteForce maximises fills first regardless of weights
      if (optimize(sc.items, sc.requests, { weights: weak, mode: 'v2' }).matches.length !== bf.fills) v2Bad++;
      if (optimize(sc.items, sc.requests, { weights: weak, mode: 'legacy' }).matches.length !== bf.fills) legacyBad++;
    }
    expect(v2Bad).toBe(0);
    expect(legacyBad).toBeGreaterThan(0); // demonstrates why the change was justified
  });

  it('dominantFillReward never lowers the configured reward', () => {
    expect(dominantFillReward(500, 24, 100000)).toBe(100000);
    expect(dominantFillReward(500, 400, 100000)).toBe(400001);
  });

  it('is deterministic: identical input gives identical output', () => {
    const sc = generateScenario(77, { items: 30, requests: 40, pendingShare: 0.2 });
    const a = optimize(sc.items, sc.requests).matches;
    const b = optimize(sc.items, sc.requests).matches;
    expect(a).toEqual(b);
  });

  it('v2 does not depend on input order (shuffled rows give the same assignment)', () => {
    for (let s = 0; s < 30; s++) {
      const sc = generateScenario(300 + s, { items: 20, requests: 26 });
      const r = rng(s);
      const shuffle = <T,>(xs: T[]) => xs.map((x) => [r(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
      const key = (res: ReturnType<typeof optimize>) => res.matches.map((m) => pairKey(m.itemId, m.requestId)).sort();
      expect(key(optimize(shuffle(sc.items), shuffle(sc.requests)))).toEqual(key(optimize(sc.items, sc.requests)));
    }
  });

  it('every match satisfies the hard constraints and uses each item/request once (1,000 scenarios, both methods)', () => {
    for (let s = 0; s < 1000; s++) {
      const sc = generateScenario(s, { items: 15, requests: 20, pendingShare: 0.25 });
      for (const res of [optimize(sc.items, sc.requests), firstComeFirstServed(sc.items, sc.requests)]) {
        const m = computeMetrics(res, sc.items, sc.requests);
        expect(m.compliance).toBe(1);
        expect(m.unique).toBe(true);
      }
    }
  });

  it('never fills fewer requests than FCFS', () => {
    for (let s = 0; s < 500; s++) {
      const sc = generateScenario(20000 + s, { items: 18, requests: 25 });
      expect(optimize(sc.items, sc.requests).matches.length).toBeGreaterThanOrEqual(firstComeFirstServed(sc.items, sc.requests).matches.length);
    }
  });

  it('respects vetoed pairs', () => {
    const items = [item({ id: 'A' })];
    const requests = [req({ id: 'R' })];
    expect(optimize(items, requests, { vetoedPairs: new Set([pairKey('A', 'R')]) }).matches).toHaveLength(0);
  });

  it('uses precise coordinates when given (v2)', () => {
    const it0 = item({ id: 'A', location: { lat: 35.2271, lng: -80.8431 } });
    const rq = req({ id: 'R', region: 'Charlotte', location: { lat: 35.3, lng: -80.8431 } });
    const m = optimize([it0], [rq]).matches[0]!;
    expect(m.miles).toBeGreaterThan(4);
    expect(m.miles).toBeLessThan(6);
  });

  it('throws on unknown region without coordinates in v2 (no silent 0-mile distances)', () => {
    expect(() => optimize([item({ id: 'A', region: 'Atlantis' })], [req({ id: 'R' })])).toThrow(/Unknown region/);
  });

  it('handles larger pools quickly', () => {
    const sc = generateScenario(1, { items: 150, requests: 200 });
    const r = optimize(sc.items, sc.requests);
    expect(r.matrixSize).toBe(200);
    expect(r.ms).toBeLessThan(5000);
  });
});

describe('explanations and impact explorer', () => {
  const items = [item({ id: 'A', type: 'Manual wheelchair', seatWidth: 17 }), item({ id: 'B', type: 'Manual wheelchair', seatWidth: 19 })];
  const requests = [
    req({ id: 'R1', accepts: ['Manual wheelchair'], seatWidth: 18, waitingDays: 30 }),
    req({ id: 'R2', accepts: ['Manual wheelchair'], seatWidth: 16, waitingDays: 5, urgency: 3 }),
    req({ id: 'R3', accepts: ['Manual wheelchair'], seatWidth: 24 }),
  ];

  it('explains a match with checks, cost terms and competitors', () => {
    const res = optimize(items, requests);
    const m = res.matches.find((x) => x.requestId === 'R2')!;
    const e = explainMatch(m, items, requests, res);
    expect(e.checks.every((c) => c.pass)).toBe(true);
    expect(e.cost.urgencyReward).toBe(360);
    expect(e.competingRequests.map((c) => c.requestId)).toEqual(['R1']);
    expect(e.rationale.length).toBeGreaterThan(2);
  });

  it('explains why a request is unmatched', () => {
    const res = optimize(items, requests);
    const why = explainUnmatched('R3', items, requests, res);
    expect(why.kind).toBe('no-compatible-item');
  });

  it('shows when a manual override takes the only compatible item from someone else', () => {
    const impact = evaluateOverride('A', 'R1', items, requests);
    expect(impact.feasible).toBe(true);
    expect(impact.delta.filled).toBe(-1);
    expect(impact.displaced).toEqual(['R2']);
    expect(impact.displacedOnlyOption).toEqual(['R2']);
    expect(impact.delta.urgentFilled).toBe(-1);
  });

  it('refuses overrides that break a hard constraint', () => {
    const impact = evaluateOverride('A', 'R3', items, requests);
    expect(impact.feasible).toBe(false);
    expect(impact.reason).toMatch(/hard requirement/);
  });

  it('an override equal to the optimal choice changes nothing', () => {
    const impact = evaluateOverride('A', 'R2', items, requests);
    expect(impact.delta.filled).toBe(0);
    expect(impact.displaced).toEqual([]);
  });

  it('compareMethods runs both methods on the same input', () => {
    const c = compareMethods(items, requests);
    expect(c.optMetrics.filled).toBe(2);
    expect(c.fcfsMetrics.filled).toBe(1);
    expect(c.diff.gained).toContain('R2');
  });
});

describe('experiment', () => {
  it('is reproducible for the same seeds', () => {
    const cfg = { runs: 20, seed0: 123, items: 10, requests: 14, mode: 'v2' as const };
    const a = runExperiment(cfg);
    const b = runExperiment(cfg);
    expect(a.rows.map((r) => [r.fcfs.filled, r.opt.filled])).toEqual(b.rows.map((r) => [r.fcfs.filled, r.opt.filled]));
  });

  it('supports urgency mix and spread options', () => {
    const x = runExperiment({ runs: 10, seed0: 1, items: 10, requests: 14, mode: 'v2', urgencyWeights: [0, 0, 1], spread: 'wide' });
    expect(x.opt.urgentTotal).toBe(140);
    const y = runExperiment({ runs: 10, seed0: 1, items: 10, requests: 14, mode: 'v2', spread: 'compact' });
    expect(y.rows).toHaveLength(10);
  });
});
