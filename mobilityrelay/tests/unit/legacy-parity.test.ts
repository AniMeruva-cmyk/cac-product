/**
 * The TypeScript engine in 'legacy' mode must reproduce the original
 * prototype (legacy/engine.js, a verbatim copy) exactly.
 */
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { firstComeFirstServed, optimize } from '@/lib/engine/allocate';
import { isCompatible } from '@/lib/engine/compatibility';
import { runExperiment, README_EXPERIMENT } from '@/lib/engine/experiment';
import { hungarian } from '@/lib/engine/hungarian';
import { generateScenario, rng } from '@/lib/engine/simulate';

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Legacy: any = require('../../legacy/engine.js');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toLegacy(s: ReturnType<typeof generateScenario>): { items: any[]; requests: any[] } {
  return {
    items: s.items.map((i) => ({ id: i.id, type: i.type, seatWidth: i.seatWidth, weightLimit: i.weightLimit, condition: i.condition, town: i.region, status: i.eligible ? 'approved' : 'pending' })),
    requests: s.requests.map((r) => ({ id: r.id, who: r.who, accepts: r.accepts, seatWidth: r.seatWidth, weight: r.weight, urgency: r.urgency, waiting: r.waitingDays, town: r.region, status: 'open' })),
  };
}

describe('legacy parity', () => {
  it('scenario generator reproduces the prototype draw-for-draw (300 seeds, with pending items)', () => {
    for (let s = 0; s < 300; s++) {
      const mine = toLegacy(generateScenario(s, { items: 24, requests: 32, pendingShare: 0.2 }));
      const theirs = Legacy.generate(s, 24, 32, 0.2);
      expect(mine).toEqual(theirs);
    }
  });

  it('PRNG matches the prototype', () => {
    const a = rng(2026), b = Legacy.rng(2026);
    for (let i = 0; i < 1000; i++) expect(a()).toBe(b());
  });

  it('Hungarian solver output is identical to the prototype on 300 random matrices', () => {
    for (let s = 1; s <= 300; s++) {
      const r = rng(s);
      const n = 1 + Math.floor(r() * 12);
      const a = Array.from({ length: n }, () => Array.from({ length: n }, () => r() * 2000 - 1000));
      expect(hungarian(a)).toEqual(Legacy.hungarian(a));
    }
  });

  it('compatibility rules are identical to the prototype feasible()', () => {
    for (let s = 0; s < 100; s++) {
      const sc = generateScenario(s, { items: 12, requests: 12, pendingShare: 0.3 });
      const lg = toLegacy(sc);
      sc.items.forEach((it, i) => sc.requests.forEach((rq, j) => {
        expect(isCompatible(it, rq)).toBe(Legacy.feasible(lg.items[i], lg.requests[j]));
      }));
    }
  });

  it('optimize() and FCFS produce exactly the same matches as the prototype (400 seeds)', () => {
    for (let s = 0; s < 400; s++) {
      const sc = generateScenario(s, { items: 24, requests: 32, pendingShare: s % 2 ? 0.2 : 0 });
      const lg = toLegacy(sc);
      const mineOpt = optimize(sc.items, sc.requests, { mode: 'legacy' }).matches.map((m) => [m.itemId, m.requestId, m.miles]);
      const theirOpt = Legacy.optimize(lg.items, lg.requests).matches.map((m: { itemId: string; requestId: string; miles: number }) => [m.itemId, m.requestId, m.miles]);
      expect(mineOpt).toEqual(theirOpt);
      const mineF = firstComeFirstServed(sc.items, sc.requests, { mode: 'legacy' }).matches.map((m) => [m.itemId, m.requestId]);
      const theirF = Legacy.fcfs(lg.items, lg.requests).matches.map((m: { itemId: string; requestId: string }) => [m.itemId, m.requestId]);
      expect(mineF).toEqual(theirF);
    }
  });

  it('reproduces the published README experiment exactly', () => {
    const x = runExperiment({ ...README_EXPERIMENT });
    const L = Legacy.experiment(200, 2026, 24, 32);
    expect(x.fcfs.meanFilled).toBeCloseTo(L.fcfs.meanFilled, 10);
    expect(x.opt.meanFilled).toBeCloseTo(L.opt.meanFilled, 10);
    expect(x.fcfs.urgentRate).toBeCloseTo(L.fcfs.urgentRate, 10);
    expect(x.opt.urgentRate).toBeCloseTo(L.opt.urgentRate, 10);
    expect(x.fcfs.meanMiles).toBeCloseTo(L.fcfs.meanMiles, 10);
    expect(x.opt.meanMiles).toBeCloseTo(L.opt.meanMiles, 10);
    expect([x.optMore, x.ties, x.fcfsMore]).toEqual([L.optMore, L.ties, L.fcfsMore]);
    // The numbers printed in the original README:
    expect(x.fcfs.meanFilled.toFixed(2)).toBe('20.60');
    expect(x.opt.meanFilled.toFixed(2)).toBe('21.05');
    expect((x.fcfs.urgentRate * 100).toFixed(1)).toBe('64.8');
    expect((x.opt.urgentRate * 100).toFixed(1)).toBe('91.8');
    expect(x.fcfs.meanMiles.toFixed(1)).toBe('13.5');
    expect(x.opt.meanMiles.toFixed(1)).toBe('12.2');
    expect([x.optMore, x.ties, x.fcfsMore]).toEqual([77, 123, 0]);
  });

  it('v2 mode gives the same README headline numbers (no silent change in results)', () => {
    const x = runExperiment({ ...README_EXPERIMENT, mode: 'v2' });
    expect(x.fcfs.meanFilled.toFixed(2)).toBe('20.60');
    expect(x.opt.meanFilled.toFixed(2)).toBe('21.05');
    expect([x.optMore, x.ties, x.fcfsMore]).toEqual([77, 123, 0]);
    expect((x.opt.urgentRate * 100).toFixed(1)).toBe('91.8');
  });
});
