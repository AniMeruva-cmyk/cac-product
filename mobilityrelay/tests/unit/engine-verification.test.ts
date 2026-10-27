/**
 * Independent verification of the matching engine.
 *
 * The brute-force reference below is written separately from the optimizer:
 * it enumerates EVERY assignment, uses only the public compatibility rules
 * (isCompatible + travelOk on the same distance), and ranks plans
 * lexicographically: most requests filled first, then lowest total secondary
 * cost. The optimizer must agree on both numbers for every random problem,
 * including the v3 attributes, missing data, travel limits, ties and changed
 * policies.
 */
import { describe, expect, it } from 'vitest';
import {
  costBreakdown,
  evaluateOverride,
  explainMatch,
  firstComeFirstServed,
  isCompatible,
  LEGACY_WEIGHTS,
  optimize,
  pairKey,
  pairMiles,
  rng,
  type EngineItem,
  type EngineRequest,
  type Weights,
} from '@/lib/engine';
import { REGION_NAMES } from '@/lib/engine/geo';
import type { EquipmentType } from '@/lib/engine/types';

const TYPES: EquipmentType[] = ['Manual wheelchair', 'Transport chair', 'Walker', 'Rollator'];
const pick = <T,>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
const maybe = <T,>(r: () => number, p: number, v: () => T): T | null => (r() < p ? v() : null);

/** Random small problem with every v3 attribute, including unknown (null) measurements. */
function problem(seed: number, nI: number, nR: number) {
  const r = rng(seed);
  const items: EngineItem[] = Array.from({ length: nI }, (_, i) => {
    const type = pick(r, TYPES);
    const seated = type === 'Manual wheelchair' || type === 'Transport chair';
    const walking = type === 'Walker' || type === 'Rollator';
    const hmin = 28 + Math.floor(r() * 6);
    return {
      id: `I${i}`,
      type,
      seatWidth: seated ? 16 + Math.floor(r() * 5) : null,
      weightLimit: pick(r, [250, 300, 350]),
      region: pick(r, REGION_NAMES),
      eligible: r() > 0.1,
      seatDepth: seated ? maybe(r, 0.6, () => 15 + Math.floor(r() * 5)) : null,
      overallWidth: maybe(r, 0.6, () => 22 + Math.floor(r() * 8)),
      foldable: maybe(r, 0.7, () => r() > 0.4),
      handleHeightMin: walking && r() > 0.3 ? hmin : null,
      handleHeightMax: walking && r() > 0.3 ? hmin + 6 : null,
      brakesChecked: type === 'Rollator' ? (r() < 0.6 ? true : r() < 0.5 ? false : null) : null,
      canDeliver: r() < 0.25,
    };
  });
  const requests: EngineRequest[] = Array.from({ length: nR }, (_, j) => {
    const accepts = TYPES.filter(() => r() < 0.45);
    if (!accepts.length) accepts.push(pick(r, TYPES));
    const seated = accepts.some((t) => t === 'Manual wheelchair' || t === 'Transport chair');
    return {
      id: `R${j}`,
      accepts,
      seatWidth: seated ? 16 + Math.floor(r() * 5) : null,
      weight: 150 + Math.floor(r() * 180),
      urgency: (1 + Math.floor(r() * 3)) as 1 | 2 | 3,
      waitingDays: Math.floor(r() * 40),
      region: pick(r, REGION_NAMES),
      open: r() > 0.1,
      seatDepth: maybe(r, 0.25, () => 15 + Math.floor(r() * 5)),
      maxOverallWidth: maybe(r, 0.25, () => 24 + Math.floor(r() * 6)),
      needsFoldable: r() < 0.2,
      handleHeight: maybe(r, 0.2, () => 30 + Math.floor(r() * 6)),
      needsDelivery: r() < 0.1,
      maxTravelMiles: maybe(r, 0.3, () => 8 + Math.floor(r() * 30)),
    };
  });
  return { items, requests };
}

// Specification of the travel rule, written out independently: without a routed
// distance, the straight-line estimate × 1.4 must be within the recipient's limit.
const travelSpec = (it: EngineItem, rq: EngineRequest) => rq.maxTravelMiles == null || it.canDeliver === true || pairMiles(it, rq, 'v2') * 1.4 <= rq.maxTravelMiles;
const feasible = (it: EngineItem, rq: EngineRequest, vetoed?: ReadonlySet<string>) => isCompatible(it, rq, vetoed) && travelSpec(it, rq);

function bruteForce(items: EngineItem[], requests: EngineRequest[], w: Weights, forced?: [string, string], vetoed?: ReadonlySet<string>) {
  const its = items.filter((i) => i.eligible);
  const rqs = requests.filter((q) => q.open);
  let best = { fills: -1, secondary: Infinity };
  const used = new Set<number>();
  const rec = (i: number, fills: number, sec: number, forcedOk: boolean) => {
    if (i === its.length) {
      if (forced && !forcedOk) return;
      if (fills > best.fills || (fills === best.fills && sec < best.secondary - 1e-9)) best = { fills, secondary: sec };
      return;
    }
    const isForcedItem = forced && its[i]!.id === forced[0];
    if (!isForcedItem) rec(i + 1, fills, sec, forcedOk);
    rqs.forEach((rq, j) => {
      if (used.has(j) || !feasible(its[i]!, rq, vetoed)) return;
      if (isForcedItem && rq.id !== forced![1]) return;
      if (forced && !isForcedItem && rq.id === forced[1]) return;
      used.add(j);
      rec(i + 1, fills + 1, sec + costBreakdown(its[i]!, rq, w, pairMiles(its[i]!, rq, 'v2'), 0).total, forcedOk || !!isForcedItem);
      used.delete(j);
    });
  };
  rec(0, 0, 0, false);
  return best;
}

const secondary = (res: ReturnType<typeof optimize>) => res.matches.reduce((t, m) => t + m.cost.total + m.cost.fillReward, 0);

describe('optimizer vs independent brute force (v3 attributes, missing data, travel limits)', () => {
  it('agrees on fills and secondary cost for 600 random problems', () => {
    const bad: number[] = [];
    for (let s = 0; s < 600; s++) {
      const r = rng(70000 + s);
      const { items, requests } = problem(70000 + s, 1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6));
      const res = optimize(items, requests);
      const bf = bruteForce(items, requests, LEGACY_WEIGHTS);
      if (res.matches.length !== bf.fills || Math.abs(secondary(res) - bf.secondary) > 1e-6) bad.push(s);
      for (const m of res.matches) {
        const it = items.find((i) => i.id === m.itemId)!;
        const rq = requests.find((q) => q.id === m.requestId)!;
        expect(feasible(it, rq), `seed ${s} ${m.itemId}->${m.requestId}`).toBe(true);
      }
    }
    expect(bad).toEqual([]);
  });

  it('the reference has teeth: it detects the weaker baselines as suboptimal on some problems', () => {
    let fcfsWorse = 0;
    for (let s = 0; s < 300; s++) {
      const { items, requests } = problem(70000 + s, 5, 6);
      const bf = bruteForce(items, requests, LEGACY_WEIGHTS);
      const f = firstComeFirstServed(items, requests);
      expect(f.matches.length).toBeLessThanOrEqual(bf.fills);
      if (f.matches.length < bf.fills || (f.matches.length === bf.fills && secondary(f) > bf.secondary + 1e-6)) fcfsWorse++;
    }
    expect(fcfsWorse).toBeGreaterThan(20);
  });

  it('unknown measurements never satisfy a stated requirement', () => {
    const it: EngineItem = { id: 'I', type: 'Walker', seatWidth: null, weightLimit: 300, region: 'Charlotte', eligible: true, overallWidth: null, foldable: null, handleHeightMin: null, handleHeightMax: null };
    const base: EngineRequest = { id: 'R', accepts: ['Walker'], seatWidth: null, weight: 200, urgency: 2, waitingDays: 1, region: 'Charlotte', open: true };
    expect(isCompatible(it, base)).toBe(true);
    expect(isCompatible(it, { ...base, maxOverallWidth: 30 })).toBe(false);
    expect(isCompatible(it, { ...base, needsFoldable: true })).toBe(false);
    expect(isCompatible(it, { ...base, handleHeight: 32 })).toBe(false);
  });
});

describe('scarcity, ties and multiple optimal solutions', () => {
  it('one item, many compatible requests: exactly one match, to the highest-priority request', () => {
    const it: EngineItem = { id: 'ONLY', type: 'Walker', seatWidth: null, weightLimit: 300, region: 'Charlotte', eligible: true };
    const rq = (id: string, urgency: 1 | 2 | 3, waitingDays: number): EngineRequest => ({ id, accepts: ['Walker'], seatWidth: null, weight: 200, urgency, waitingDays, region: 'Charlotte', open: true });
    const res = optimize([it], [rq('A', 1, 30), rq('B', 3, 2), rq('C', 2, 10)]);
    expect(res.matches.map((m) => m.requestId)).toEqual(['B']);
    expect(res.unmatchedRequestIds.sort()).toEqual(['A', 'C']);
  });

  it('identical candidates: a stable, documented tie-break that does not depend on input order', () => {
    const items = ['I3', 'I1', 'I2'].map((id): EngineItem => ({ id, type: 'Walker', seatWidth: null, weightLimit: 300, region: 'Charlotte', eligible: true }));
    const reqs = ['R2', 'R1'].map((id): EngineRequest => ({ id, accepts: ['Walker'], seatWidth: null, weight: 200, urgency: 2, waitingDays: 5, region: 'Charlotte', open: true }));
    const a = optimize(items, reqs).matches.map((m) => pairKey(m.itemId, m.requestId)).sort();
    const b = optimize([...items].reverse(), [...reqs].reverse()).matches.map((m) => pairKey(m.itemId, m.requestId)).sort();
    expect(a).toEqual(b);
    expect(a).toHaveLength(2);
    // Many plans are optimal here; the cost of the chosen one equals the brute-force optimum.
    expect(secondary(optimize(items, reqs))).toBeCloseTo(bruteForce(items, reqs, LEGACY_WEIGHTS).secondary, 9);
  });

  it('repeated runs are byte-for-byte identical (200 random problems)', () => {
    for (let s = 0; s < 200; s++) {
      const { items, requests } = problem(80000 + s, 12, 15);
      expect(JSON.stringify(optimize(items, requests).matches)).toBe(JSON.stringify(optimize(items, requests).matches));
    }
  });

  it('no eligible assignments: nothing matched, everything reported', () => {
    const { items, requests } = problem(4242, 6, 6);
    const none = items.map((i) => ({ ...i, eligible: false }));
    const res = optimize(none, requests);
    expect(res.matches).toEqual([]);
    expect(res.unmatchedRequestIds.length).toBe(requests.filter((r) => r.open).length);
    expect(firstComeFirstServed(none, requests).matches).toEqual([]);
  });
});

describe('changed priority settings', () => {
  const policies: Weights[] = [
    LEGACY_WEIGHTS,
    { ...LEGACY_WEIGHTS, urgency: 400, waiting: 0 },
    { ...LEGACY_WEIGHTS, urgency: 0, waiting: 10 },
    { ...LEGACY_WEIGHTS, mile: 20, urgency: 10 },
    { ...LEGACY_WEIGHTS, match: 0, urgency: 0, waiting: 0, mile: 1, seatInch: 0 },
  ];
  it('weights change WHO is helped, never HOW MANY (lexicographic), and each is brute-force optimal', () => {
    for (let s = 0; s < 250; s++) {
      const r = rng(90000 + s);
      const { items, requests } = problem(90000 + s, 1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6));
      const fills = new Set<number>();
      for (const w of policies) {
        const res = optimize(items, requests, { weights: w, mode: 'v2' });
        const bf = bruteForce(items, requests, w);
        fills.add(res.matches.length);
        expect(res.matches.length).toBe(bf.fills);
        expect(secondary(res)).toBeCloseTo(bf.secondary, 6);
      }
      expect(fills.size).toBe(1);
    }
  });
});

describe('manual overrides', () => {
  it('the override plan is the best plan that contains the forced pair (vs brute force)', () => {
    let checked = 0;
    for (let s = 0; s < 300 && checked < 150; s++) {
      const { items, requests } = problem(60000 + s, 5, 5);
      const pairs = items.flatMap((i) => requests.filter((q) => i.eligible && q.open && feasible(i, q)).map((q) => [i.id, q.id] as [string, string]));
      if (!pairs.length) continue;
      const [iid, rid] = pairs[s % pairs.length]!;
      const imp = evaluateOverride(iid, rid, items, requests);
      expect(imp.feasible).toBe(true);
      const bf = bruteForce(items, requests, LEGACY_WEIGHTS, [iid, rid]);
      expect(imp.override!.matches.length).toBe(bf.fills);
      expect(imp.override!.matches.some((m) => m.itemId === iid && m.requestId === rid)).toBe(true);
      expect(imp.delta.filled).toBeLessThanOrEqual(0);
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('an override that breaks a hard requirement is refused with the failing rule', () => {
    const it: EngineItem = { id: 'W', type: 'Walker', seatWidth: null, weightLimit: 250, region: 'Charlotte', eligible: true };
    const rq: EngineRequest = { id: 'R', accepts: ['Walker'], seatWidth: null, weight: 300, urgency: 3, waitingDays: 1, region: 'Charlotte', open: true };
    const imp = evaluateOverride('W', 'R', [it], [rq]);
    expect(imp.feasible).toBe(false);
    expect(imp.reason).toMatch(/weight|lb/i);
  });
});

describe('explanations distinguish checked, unchecked and human confirmation', () => {
  it('lists what the engine could not check and what a coordinator must confirm', () => {
    const it: EngineItem = { id: 'W', type: 'Rollator', seatWidth: null, weightLimit: 300, region: 'Charlotte', eligible: true, brakesChecked: true, overallWidth: null };
    const rq: EngineRequest = { id: 'R', accepts: ['Rollator'], seatWidth: null, weight: 200, urgency: 2, waitingDays: 3, region: 'Charlotte', open: true };
    const res = optimize([it], [rq]);
    const exp = explainMatch(res.matches[0]!, [it], [rq], res);
    expect(exp.notChecked.join(' ')).toMatch(/Doorway fit/);
    expect(exp.notChecked.join(' ')).toMatch(/Handle height/);
    expect(exp.confirmBeforeHandoff.join(' ')).toMatch(/does not assess medical suitability/);
    expect(exp.confirmBeforeHandoff.join(' ')).toMatch(/brakes/);
    const stated = explainMatch(optimize([{ ...it, overallWidth: 24, handleHeightMin: 30, handleHeightMax: 36 }], [{ ...rq, maxOverallWidth: 26, handleHeight: 33 }]).matches[0]!, [{ ...it, overallWidth: 24, handleHeightMin: 30, handleHeightMax: 36 }], [{ ...rq, maxOverallWidth: 26, handleHeight: 33 }], optimize([{ ...it, overallWidth: 24, handleHeightMin: 30, handleHeightMax: 36 }], [{ ...rq, maxOverallWidth: 26, handleHeight: 33 }]));
    expect(stated.notChecked.join(' ')).not.toMatch(/Doorway fit|Handle height/);
  });
});

describe('scale', () => {
  it('solves 300 items × 400 requests with v3 attributes in under 2 seconds', () => {
    const { items, requests } = problem(12345, 300, 400);
    const t0 = performance.now();
    const res = optimize(items, requests);
    const ms = performance.now() - t0;
    expect(res.matches.length).toBeGreaterThan(0);
    expect(ms).toBeLessThan(2000);
  });
});
