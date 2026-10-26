import type { GeoPoint } from './types';

/**
 * Town centroids used by the original prototype (Charlotte, NC region).
 * Order matters: the legacy simulator picks towns by index.
 */
export const REGIONS: Readonly<Record<string, GeoPoint>> = Object.freeze({
  Charlotte: { lat: 35.2271, lng: -80.8431 },
  Matthews: { lat: 35.1168, lng: -80.7237 },
  'Mint Hill': { lat: 35.1796, lng: -80.6473 },
  Monroe: { lat: 34.9854, lng: -80.5495 },
  'Indian Trail': { lat: 35.0768, lng: -80.6692 },
  Waxhaw: { lat: 34.9246, lng: -80.7434 },
  Pineville: { lat: 35.0832, lng: -80.8923 },
  Huntersville: { lat: 35.4107, lng: -80.8429 },
  Concord: { lat: 35.4088, lng: -80.5795 },
  Kannapolis: { lat: 35.4874, lng: -80.6217 },
  Gastonia: { lat: 35.2621, lng: -81.1873 },
  Mooresville: { lat: 35.5849, lng: -80.8101 },
});
export const REGION_NAMES: readonly string[] = Object.keys(REGIONS);

const EARTH_RADIUS_MI = 3958.8;

/** Great-circle (straight-line) distance in miles. Same formula as the prototype. */
export function haversineMiles(p: GeoPoint, q: GeoPoint): number {
  const rad = Math.PI / 180;
  const dLat = (q.lat - p.lat) * rad;
  const dLon = (q.lng - p.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.sqrt(h));
}

/** Legacy behaviour: distance between region centroids; 0 if either region is unknown. */
export function legacyMiles(a: string, b: string): number {
  const p = REGIONS[a];
  const q = REGIONS[b];
  if (!p || !q) return 0;
  return haversineMiles(p, q);
}

export class UnknownLocationError extends Error {
  constructor(region: string) {
    super(`Unknown region "${region}" and no coordinates supplied`);
    this.name = 'UnknownLocationError';
  }
}

/** Resolve a point: explicit coordinates win, otherwise the region centroid. */
export function resolvePoint(region: string, location?: GeoPoint | null): GeoPoint {
  if (location && Number.isFinite(location.lat) && Number.isFinite(location.lng)) return location;
  const c = REGIONS[region];
  if (!c) throw new UnknownLocationError(region);
  return c;
}
