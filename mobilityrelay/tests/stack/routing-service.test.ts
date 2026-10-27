/**
 * Contract check of a REAL OSRM-compatible routing service, for staging.
 * Runs only when ROUTING_URL is set (e.g. ROUTING_URL=https://osrm.staging.example).
 * Checks response format, coordinate order (longitude,latitude), units
 * (meters -> miles), plausibility against the straight line, and timeouts.
 */
import { describe, expect, it } from 'vitest';
import { osrmProvider, plausible, prefetchRoutes, RouteCache } from '@/lib/routing';
import { haversineMiles, REGIONS } from '@/lib/engine/geo';

const URL_ = process.env.ROUTING_URL ?? '';

describe.skipIf(!URL_)('real routing service contract', () => {
  const p = osrmProvider(URL_);
  const pairs: [keyof typeof REGIONS, keyof typeof REGIONS][] = [['Charlotte', 'Concord'], ['Charlotte', 'Gastonia'], ['Matthews', 'Huntersville']];

  it('returns road distances in miles that are plausible against the straight line', async () => {
    for (const [a, b] of pairs) {
      const road = (await p.table([REGIONS[a]!], [REGIONS[b]!]))[0]![0]!;
      const straight = haversineMiles(REGIONS[a]!, REGIONS[b]!);
      expect({ a, b, plausible: plausible(road, straight) }).toEqual({ a, b, plausible: true });
      expect(road / straight).toBeLessThan(3); // miles, not meters or kilometers
    }
  });

  it('uses longitude,latitude order (swapping it gives no sensible route)', async () => {
    const swapped = { lat: REGIONS.Charlotte!.lng, lng: REGIONS.Charlotte!.lat }; // somewhere in Antarctica
    const r = await p.table([swapped], [REGIONS.Concord!]).catch(() => [[null]]);
    const d = r[0]![0];
    expect(d === null || d! > 1000).toBe(true);
  });

  it('a very short timeout falls back to labelled estimates instead of failing the run', async () => {
    const cache = new RouteCache();
    const item = { id: 'E', type: 'Walker', weightLimit: 300, seatWidth: null, region: 'Charlotte', eligible: true } as never;
    const req = { id: 'R', accepts: ['Walker'], weight: 180, seatWidth: null, urgency: 2, waitingDays: 1, region: 'Concord', open: true } as never;
    const rep = await prefetchRoutes(p, cache, [item], [req], 1);
    expect(rep.fallback + rep.routed).toBe(rep.requested);
  });
});
