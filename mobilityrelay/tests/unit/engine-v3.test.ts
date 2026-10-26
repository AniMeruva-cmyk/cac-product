/** v3 engine: extended mandatory attributes, transportation, preferences, deadlines, routed distance. */
import { describe, expect, it } from 'vitest';
import {
  checkCompatibility,
  computeMetrics,
  costBreakdown,
  firstComeFirstServed,
  generateScenario,
  isCompatible,
  LEGACY_WEIGHTS,
  nearestGreedy,
  optimize,
  pairMiles,
  rng,
  travelOk,
  type EngineItem,
  type EngineRequest,
} from '@/lib/engine';

const item = (o: Partial<EngineItem> & { id: string }): EngineItem => ({ type: 'Walker', seatWidth: null, weightLimit: 300, region: 'Charlotte', eligible: true, ...o });
const req = (o: Partial<EngineRequest> & { id: string }): EngineRequest => ({ accepts: ['Walker'], seatWidth: null, weight: 180, urgency: 1, waitingDays: 0, region: 'Charlotte', open: true, ...o });
const chair = (o: Partial<EngineItem> & { id: string }) => item({ type: 'Manual wheelchair', seatWidth: 18, ...o });
const chairReq = (o: Partial<EngineRequest> & { id: string }) => req({ accepts: ['Manual wheelchair'], seatWidth: 18, ...o });

describe('v3 mandatory attributes', () => {
  it('seat depth within 2 inches; unknown depth fails', () => {
    expect(isCompatible(chair({ id: 'A', seatDepth: 16 }), chairReq({ id: 'R', seatDepth: 17 }))).toBe(true);
    expect(isCompatible(chair({ id: 'A', seatDepth: 14 }), chairReq({ id: 'R', seatDepth: 17 }))).toBe(false);
    expect(isCompatible(chair({ id: 'A' }), chairReq({ id: 'R', seatDepth: 17 }))).toBe(false);
  });
  it('overall width must fit the doorway; unknown width fails', () => {
    expect(isCompatible(chair({ id: 'A', overallWidth: 25 }), chairReq({ id: 'R', maxOverallWidth: 28 }))).toBe(true);
    expect(isCompatible(chair({ id: 'A', overallWidth: 30 }), chairReq({ id: 'R', maxOverallWidth: 28 }))).toBe(false);
    expect(isCompatible(chair({ id: 'A' }), chairReq({ id: 'R', maxOverallWidth: 28 }))).toBe(false);
  });
  it('foldability, handle height range, rollator brakes', () => {
    expect(isCompatible(item({ id: 'A', foldable: true }), req({ id: 'R', needsFoldable: true }))).toBe(true);
    expect(isCompatible(item({ id: 'A', foldable: false }), req({ id: 'R', needsFoldable: true }))).toBe(false);
    expect(isCompatible(item({ id: 'A', handleHeightMin: 30, handleHeightMax: 38 }), req({ id: 'R', handleHeight: 34 }))).toBe(true);
    expect(isCompatible(item({ id: 'A', handleHeightMin: 30, handleHeightMax: 33 }), req({ id: 'R', handleHeight: 34 }))).toBe(false);
    expect(isCompatible(item({ id: 'A' }), req({ id: 'R', handleHeight: 34 }))).toBe(false);
    expect(isCompatible(item({ id: 'A', type: 'Rollator', brakesChecked: false }), req({ id: 'R', accepts: ['Rollator'] }))).toBe(false);
    expect(isCompatible(item({ id: 'A', type: 'Rollator', brakesChecked: true }), req({ id: 'R', accepts: ['Rollator'] }))).toBe(true);
  });
  it('rollator brakes are tri-state: unknown (null or missing) is treated as not passed', () => {
    for (const b of [null, undefined]) {
      const it = item({ id: 'A', type: 'Rollator', brakesChecked: b });
      expect(isCompatible(it, req({ id: 'R', accepts: ['Rollator'] }))).toBe(false);
      const c = checkCompatibility(it, req({ id: 'R', accepts: ['Rollator'] })).checks.find((x) => x.key === 'brakes')!;
      expect(c.pass).toBe(false);
      expect(c.detail).toMatch(/not recorded/);
    }
  });
  it('delivery requirement', () => {
    expect(isCompatible(item({ id: 'A', canDeliver: false }), req({ id: 'R', needsDelivery: true }))).toBe(false);
    expect(isCompatible(item({ id: 'A', canDeliver: true }), req({ id: 'R', needsDelivery: true }))).toBe(true);
  });
  it('reports failing extended checks by name', () => {
    const r = checkCompatibility(chair({ id: 'A', overallWidth: 31, foldable: false }), chairReq({ id: 'R', maxOverallWidth: 28, needsFoldable: true, maxTravelMiles: 1 }), undefined, 20);
    expect(r.checks.filter((c) => !c.pass).map((c) => c.key).sort()).toEqual(['fold', 'travel', 'width']);
  });
});

describe('v3 transportation', () => {
  const far = item({ id: 'FAR', region: 'Mooresville' });
  const near = item({ id: 'NEAR', region: 'Charlotte' });
  it('max travel distance is a hard rule unless the item can be delivered', () => {
    const r = req({ id: 'R', maxTravelMiles: 10 });
    expect(travelOk(far, r, pairMiles(far, r, 'v2'))).toBe(false);
    expect(travelOk({ ...far, canDeliver: true }, r, pairMiles(far, r, 'v2'))).toBe(true);
    const res = optimize([far], [r]);
    expect(res.matches).toHaveLength(0);
    expect(optimize([{ ...far, canDeliver: true }], [r]).matches).toHaveLength(1);
    expect(firstComeFirstServed([far], [r]).matches).toHaveLength(0);
    expect(optimize([far, near], [r]).matches[0]!.itemId).toBe('NEAR');
  });
  it('uses a routed distance provider when configured and flags estimates otherwise', () => {
    const r = req({ id: 'R' });
    const routed = optimize([near], [r], { distance: () => ({ miles: 7.5, estimated: false }) }).matches[0]!;
    expect(routed.miles).toBe(7.5);
    expect(routed.cost.distanceEstimated).toBe(false);
    const fallback = optimize([near], [r], { distance: () => undefined }).matches[0]!;
    expect(fallback.cost.distanceEstimated).toBe(true);
  });
  it('a shorter trip never overrides a mandatory constraint', () => {
    const r = chairReq({ id: 'R', maxOverallWidth: 26 });
    const res = optimize([chair({ id: 'WIDE_NEAR', overallWidth: 30, region: 'Charlotte' }), chair({ id: 'NARROW_FAR', overallWidth: 25, region: 'Concord' })], [r]);
    expect(res.matches.map((m) => m.itemId)).toEqual(['NARROW_FAR']);
  });
});

describe('v3 preferences and deadlines', () => {
  it('preferences never block a match but break ties toward the preferred item', () => {
    const r = req({ id: 'R', prefs: { minCondition: 'Good', wantsFoldable: true } });
    expect(optimize([item({ id: 'POOR', condition: 'Poor', foldable: false })], [r]).matches).toHaveLength(1);
    const res = optimize([item({ id: 'POOR', condition: 'Poor', foldable: false }), item({ id: 'GOOD', condition: 'Good', foldable: true })], [r]);
    expect(res.matches[0]!.itemId).toBe('GOOD');
    expect(res.matches[0]!.cost.prefsMet).toEqual(['Condition Good or better', 'Folding preferred']);
  });
  it('a near deadline raises priority', () => {
    const one = item({ id: 'ONLY' });
    const later = req({ id: 'LATER', waitingDays: 10 });
    const soon = req({ id: 'SOON', waitingDays: 2, daysUntilNeeded: 1 });
    expect(optimize([one], [later, soon]).matches[0]!.requestId).toBe('SOON');
    expect(costBreakdown(one, soon, LEGACY_WEIGHTS, 0).deadlineReward).toBe(130);
  });
  it('preferences never reduce the number of fills (lexicographic order holds)', () => {
    for (let s = 0; s < 200; s++) {
      const sc = generateScenario(400 + s, { items: 10, requests: 14 });
      const r = rng(s);
      const reqs = sc.requests.map((q) => ({ ...q, prefs: { minCondition: r() < 0.5 ? ('Like new' as const) : null, preferredType: q.accepts[q.accepts.length - 1] } }));
      const items = sc.items.map((i) => ({ ...i, condition: i.condition }));
      expect(optimize(items, reqs).matches.length).toBe(optimize(sc.items, sc.requests).matches.length);
    }
  });
});

describe('research baselines', () => {
  it('optimizer fills at least as many as nearest-compatible greedy and FCFS (500 scenarios)', () => {
    let opt = 0, greedy = 0;
    for (let s = 0; s < 500; s++) {
      const sc = generateScenario(30000 + s, { items: 18, requests: 25, pendingShare: 0.1 });
      const o = optimize(sc.items, sc.requests).matches.length;
      const g = nearestGreedy(sc.items, sc.requests).matches.length;
      const f = firstComeFirstServed(sc.items, sc.requests).matches.length;
      expect(o).toBeGreaterThanOrEqual(g);
      expect(o).toBeGreaterThanOrEqual(f);
      opt += o; greedy += g;
    }
    expect(opt).toBeGreaterThan(greedy);
  });
  it('nearest greedy respects constraints and uniqueness', () => {
    const sc = generateScenario(5, { items: 20, requests: 25, pendingShare: 0.2 });
    const m = computeMetrics(nearestGreedy(sc.items, sc.requests), sc.items, sc.requests);
    expect(m.compliance).toBe(1);
    expect(m.unique).toBe(true);
  });
});
