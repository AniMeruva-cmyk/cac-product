/**
 * Road-distance routing for matching.
 *
 * The matching engine is synchronous and deterministic, so routed distances
 * are fetched AHEAD of a run into a cache, and the engine reads them through
 * EngineOptions.distance. Any pair missing from the cache falls back to the
 * straight-line estimate and is labelled `estimated: true` everywhere it is
 * shown, so a run never mixes the two silently.
 *
 * Provider: any OSRM-compatible server (Table service). There is no default
 * public server: the OSRM project's demo server is not for production use.
 * Configure NEXT_PUBLIC_ROUTING_URL with a self-hosted OSRM or a licensed
 * provider exposing the same API. Map data © OpenStreetMap contributors (ODbL).
 *
 * Guard against misleading data: a road distance shorter than the straight
 * line (beyond rounding) is physically impossible and is discarded.
 */
import { haversineMiles, resolvePoint } from '@/lib/engine/geo';
import type { EngineItem, EngineOptions, EngineRequest, GeoPoint } from '@/lib/engine/types';

export interface RoutingProvider {
  name: string;
  attribution: string;
  /** Road distance in miles for every source × destination; null where no route exists. */
  table(sources: GeoPoint[], destinations: GeoPoint[], signal?: AbortSignal): Promise<(number | null)[][]>;
}

const METERS_PER_MILE = 1609.344;
const MAX_COORDS_PER_CALL = 100;

export function osrmProvider(baseUrl: string, fetchImpl: typeof fetch = (...a) => fetch(...a)): RoutingProvider {
  const root = baseUrl.replace(/\/+$/, '');
  return {
    name: 'OSRM',
    attribution: 'Road distances: OSRM, map data © OpenStreetMap contributors',
    async table(sources, destinations, signal) {
      const pts = [...sources, ...destinations];
      const coords = pts.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
      const src = sources.map((_, i) => i).join(';');
      const dst = destinations.map((_, i) => i + sources.length).join(';');
      const r = await fetchImpl(`${root}/table/v1/driving/${coords}?sources=${src}&destinations=${dst}&annotations=distance`, { signal });
      if (!r.ok) throw new Error(`Routing service answered ${r.status}`);
      const j = (await r.json()) as { code?: string; distances?: (number | null)[][] };
      if (j.code !== 'Ok' || !Array.isArray(j.distances)) throw new Error('Routing service returned no distances');
      return j.distances.map((row) => row.map((m) => (m == null || !Number.isFinite(m) ? null : m / METERS_PER_MILE)));
    },
  };
}

const keyOf = (p: GeoPoint) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

export class RouteCache {
  private m = new Map<string, number>();
  get size() {
    return this.m.size;
  }
  get(p: GeoPoint, q: GeoPoint): number | undefined {
    return this.m.get(`${keyOf(p)}>${keyOf(q)}`);
  }
  set(p: GeoPoint, q: GeoPoint, miles: number) {
    this.m.set(`${keyOf(p)}>${keyOf(q)}`, miles);
  }
}

/** One cache per browser session, shared by every run. */
export const sharedRouteCache = new RouteCache();

export interface PrefetchReport {
  requested: number;
  routed: number;
  /** Pairs that will use the straight-line estimate, and why. */
  fallback: number;
  discardedImplausible: number;
  error?: string;
}

/** Road distance must be at least the straight line (5% / 0.1 mi allowance for snapping to roads). */
export function plausible(road: number, straight: number): boolean {
  return Number.isFinite(road) && road >= 0 && road + 0.1 >= straight * 0.95;
}

/**
 * Fetch road distances for every eligible item × open request pair that is
 * not cached yet. Never throws: failures leave pairs on the labelled fallback.
 */
export async function prefetchRoutes(provider: RoutingProvider, cache: RouteCache, items: EngineItem[], requests: EngineRequest[], timeoutMs = 8000): Promise<PrefetchReport> {
  const srcs = new Map<string, GeoPoint>();
  const dsts = new Map<string, GeoPoint>();
  for (const it of items) if (it.eligible) srcs.set(keyOf(resolvePoint(it.region, it.location)), resolvePoint(it.region, it.location));
  for (const r of requests) if (r.open) dsts.set(keyOf(resolvePoint(r.region, r.location)), resolvePoint(r.region, r.location));
  const S = [...srcs.values()];
  const D = [...dsts.values()];
  const report: PrefetchReport = { requested: S.length * D.length, routed: 0, fallback: 0, discardedImplausible: 0 };
  const missingS = S.filter((p) => D.some((q) => cache.get(p, q) === undefined));
  if (!missingS.length) {
    report.routed = report.requested;
    return report;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const perCall = Math.max(1, MAX_COORDS_PER_CALL - D.length);
    for (let i = 0; i < missingS.length; i += perCall) {
      const chunk = missingS.slice(i, i + perCall);
      const table = await provider.table(chunk, D, ctrl.signal);
      chunk.forEach((p, a) =>
        D.forEach((q, b) => {
          const road = table[a]?.[b];
          if (road == null) return;
          if (!plausible(road, haversineMiles(p, q))) {
            report.discardedImplausible++;
            return;
          }
          cache.set(p, q, road);
        }),
      );
    }
  } catch (e) {
    report.error = e instanceof Error && e.name === 'AbortError' ? 'Routing service timed out' : e instanceof Error ? e.message : 'Routing failed';
  } finally {
    clearTimeout(timer);
  }
  for (const p of S) for (const q of D) if (cache.get(p, q) !== undefined) report.routed++;
  report.fallback = report.requested - report.routed;
  return report;
}

/** EngineOptions.distance backed by the cache; undefined → engine uses the labelled straight-line estimate. */
export function cachedDistance(cache: RouteCache): NonNullable<EngineOptions['distance']> {
  return (item, req) => {
    const miles = cache.get(resolvePoint(item.region, item.location), resolvePoint(req.region, req.location));
    return miles === undefined ? undefined : { miles, estimated: false };
  };
}

/** Configured provider from the public environment, or null (straight-line estimates only). */
export function configuredProvider(): RoutingProvider | null {
  const url = process.env.NEXT_PUBLIC_ROUTING_URL;
  return url && /^https:\/\//.test(url) ? osrmProvider(url) : null;
}
