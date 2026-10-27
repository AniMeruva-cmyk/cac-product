import { describe, expect, it, vi } from 'vitest';
import { cachedDistance, osrmProvider, plausible, prefetchRoutes, RouteCache, type RoutingProvider } from '@/lib/routing';
import { haversineMiles, REGIONS } from '@/lib/engine/geo';
import { explainMatch, firstComeFirstServed, optimize } from '@/lib/engine';
import type { EngineItem, EngineRequest } from '@/lib/engine/types';

const item = (p: Partial<EngineItem>): EngineItem => ({ id: 'I', type: 'Walker', seatWidth: null, weightLimit: 300, region: 'Charlotte', eligible: true, ...p });
const req = (p: Partial<EngineRequest>): EngineRequest => ({ id: 'R', accepts: ['Walker'], seatWidth: null, weight: 200, urgency: 2, waitingDays: 3, region: 'Charlotte', open: true, ...p });

/** Fake provider: road distance = straight line × factor. */
function fake(factor: number, calls = { n: 0 }): RoutingProvider {
  return {
    name: 'fake',
    attribution: 'test',
    async table(S, D) {
      calls.n++;
      return S.map((p) => D.map((q) => haversineMiles(p, q) * factor));
    },
  };
}

describe('routing provider and cache', () => {
  it('routes every pair, caches results and does not call the provider again', async () => {
    const calls = { n: 0 };
    const cache = new RouteCache();
    const items = [item({ id: 'A', region: 'Concord' }), item({ id: 'B', region: 'Monroe' })];
    const requests = [req({ id: 'R1', region: 'Charlotte' }), req({ id: 'R2', region: 'Gastonia' })];
    const r1 = await prefetchRoutes(fake(1.3, calls), cache, items, requests);
    expect(r1).toMatchObject({ requested: 4, routed: 4, fallback: 0 });
    const r2 = await prefetchRoutes(fake(1.3, calls), cache, items, requests);
    expect(r2.routed).toBe(4);
    expect(calls.n).toBe(1);
  });

  it('discards physically impossible road distances (shorter than the straight line)', async () => {
    const cache = new RouteCache();
    const r = await prefetchRoutes(fake(0.5), cache, [item({ region: 'Concord' })], [req({ region: 'Charlotte' })]);
    expect(r).toMatchObject({ routed: 0, fallback: 1, discardedImplausible: 1 });
    expect(plausible(10, 10)).toBe(true);
    expect(plausible(9, 10)).toBe(false);
  });

  it('falls back to labelled straight-line estimates when the provider fails or times out', async () => {
    const failing: RoutingProvider = { name: 'x', attribution: '', table: async () => { throw new Error('503'); } };
    const r = await prefetchRoutes(failing, new RouteCache(), [item({ region: 'Concord' })], [req({})]);
    expect(r).toMatchObject({ routed: 0, fallback: 1, error: '503' });
    const hanging: RoutingProvider = { name: 'x', attribution: '', table: (_s, _d, signal) => new Promise((_, rej) => signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))) };
    const r2 = await prefetchRoutes(hanging, new RouteCache(), [item({ region: 'Concord' })], [req({})], 20);
    expect(r2.error).toBe('Routing service timed out');
    const m = optimize([item({ region: 'Concord' })], [req({})], { distance: cachedDistance(new RouteCache()) }).matches[0]!;
    expect(m.cost.distanceEstimated).toBe(true);
  });

  it('enforces the travel limit on road distance when it is available (stricter than straight line)', async () => {
    const straight = haversineMiles(REGIONS.Concord!, REGIONS.Charlotte!);
    const limit = Math.ceil(straight * 1.4) + 1; // the conservative estimate fits, the real road (×1.6) does not
    const cache = new RouteCache();
    const items = [item({ id: 'FAR_BY_ROAD', region: 'Concord' })];
    const requests = [req({ id: 'R', region: 'Charlotte', maxTravelMiles: limit })];
    expect(optimize(items, requests).matches).toHaveLength(1);
    await prefetchRoutes(fake(1.6), cache, items, requests);
    const routed = optimize(items, requests, { distance: cachedDistance(cache) });
    expect(routed.matches).toHaveLength(0);
    // Delivery waives the travel limit either way.
    expect(optimize([{ ...items[0]!, canDeliver: true }], requests, { distance: cachedDistance(cache) }).matches).toHaveLength(1);
  });

  it('a straight-line estimate is never taken as proof that a travel limit is met', async () => {
    const straight = haversineMiles(REGIONS.Concord!, REGIONS.Charlotte!);
    const limit = Math.ceil(straight) + 1; // straight line is under the limit, straight × 1.4 is over it
    expect(straight * 1.4).toBeGreaterThan(limit);
    const items = [item({ id: 'E', region: 'Concord' })];
    const requests = [req({ id: 'R', region: 'Charlotte', maxTravelMiles: limit })];
    expect(optimize(items, requests).matches).toHaveLength(0); // no routing: refused
    expect(firstComeFirstServed(items, requests).matches).toHaveLength(0);
    const cache = new RouteCache();
    await prefetchRoutes(fake(1.05), cache, items, requests); // routed road distance just over the straight line
    const routed = optimize(items, requests, { distance: cachedDistance(cache) });
    expect(routed.matches).toHaveLength(1);
    const exp = explainMatch(routed.matches[0]!, items, requests, routed, { distance: cachedDistance(cache) });
    expect(exp.confirmBeforeHandoff.join(' ')).not.toMatch(/straight-line estimate/);
    // with a generous limit, an estimated pair is allowed but flagged for the coordinator to confirm
    const wide = [req({ id: 'R', region: 'Charlotte', maxTravelMiles: Math.ceil(straight * 1.4) + 1 })];
    const est = optimize(items, wide);
    expect(est.matches).toHaveLength(1);
    expect(explainMatch(est.matches[0]!, items, wide, est, {}).confirmBeforeHandoff.join(' ')).toMatch(/straight-line estimate/);
  });

  it('builds a correct OSRM table request and converts meters to miles', async () => {
    const f = vi.fn(async (url: string) => {
      expect(url).toBe('https://osrm.example/table/v1/driving/-80.84310,35.22710;-80.57950,35.40880?sources=0&destinations=1&annotations=distance');
      return new Response(JSON.stringify({ code: 'Ok', distances: [[16093.44]] }));
    });
    const p = osrmProvider('https://osrm.example/', f as unknown as typeof fetch);
    expect(await p.table([REGIONS.Charlotte!], [REGIONS.Concord!])).toEqual([[10]]);
  });
});
