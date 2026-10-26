import { REGION_NAMES, REGIONS } from './geo';
import { isSeated, type EngineItem, type EngineRequest, type EquipmentType, type Urgency } from './types';

/**
 * Seeded scenario generator.
 *
 * With default settings this reproduces the original prototype's generate()
 * draw-for-draw (verified in tests/unit/legacy-parity.test.ts), which is what
 * lets the README experiment be reproduced exactly. Extra options (urgency
 * mix, geographic spread) only change the output when set to non-default
 * values, and the 'wide' spread uses a SEPARATE random stream so it never
 * disturbs the main sequence.
 */

/** mulberry32: small, fast, deterministic PRNG returning floats in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type R = () => number;
const pick = <T>(r: R, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)]!;
function weighted<T>(r: R, pairs: ReadonlyArray<readonly [T, number]>): T {
  let x = r() * pairs.reduce((s, p) => s + p[1], 0);
  for (const [v, w] of pairs) {
    if ((x -= w) <= 0) return v;
  }
  return pairs[pairs.length - 1]![0];
}
const INITIALS = 'ABCDEFGHJKLMNPRSTVW'.split('');

export type Spread = 'compact' | 'regional' | 'wide';
export const COMPACT_REGIONS = ['Charlotte', 'Matthews', 'Mint Hill', 'Pineville', 'Indian Trail'] as const;

export interface ScenarioConfig {
  items: number;
  requests: number;
  /** Share of items still pending inspection (never matchable). */
  pendingShare?: number;
  /** Relative weights for urgency 1, 2, 3. Default [60, 28, 12] as in the prototype. */
  urgencyWeights?: readonly [number, number, number];
  /** 'regional' (default, all 12 towns), 'compact' (5 central towns) or 'wide' (12 towns ± up to ~12 mi). */
  spread?: Spread;
}

export const DEFAULT_URGENCY: readonly [number, number, number] = [60, 28, 12];

export interface SimItem extends EngineItem {
  condition: 'Like new' | 'Good' | 'Fair';
}
export interface SimRequest extends EngineRequest {
  who: string;
}
export interface Scenario {
  seed: number;
  items: SimItem[];
  requests: SimRequest[];
}

function makeItem(r: R, idx: number, pendingShare: number, towns: readonly string[]): SimItem {
  const type = weighted<EquipmentType>(r, [
    ['Manual wheelchair', 30],
    ['Transport chair', 16],
    ['Rollator', 22],
    ['Walker', 18],
    ['Knee scooter', 7],
    ['Shower chair', 7],
  ]);
  const seatWidth = isSeated(type) ? weighted(r, [[16, 2], [18, 5], [20, 2], [22, 1]] as const) : null;
  let weightLimit: number;
  if (isSeated(type)) weightLimit = seatWidth! >= 22 ? 450 : seatWidth! >= 20 ? 350 : weighted(r, [[250, 2], [300, 3]] as const);
  else if (type === 'Rollator') weightLimit = weighted(r, [[300, 5], [350, 2], [500, 1]] as const);
  else if (type === 'Walker') weightLimit = weighted(r, [[300, 4], [400, 1]] as const);
  else if (type === 'Knee scooter') weightLimit = 300;
  else weightLimit = weighted(r, [[300, 3], [400, 1]] as const);
  const condition = weighted(r, [['Like new', 2], ['Good', 5], ['Fair', 2]] as const);
  const region = pick(r, towns);
  const eligible = !(r() < pendingShare);
  // Simulated items model a completed inspection, including the rollator brake check.
  return { id: 'T-' + String(101 + idx), type, seatWidth, weightLimit, condition, region, eligible, brakesChecked: true };
}

function makeRequest(r: R, idx: number, urg: readonly [number, number, number], towns: readonly string[]): SimRequest {
  const need = weighted(r, [['chair', 46], ['walk', 40], ['knee', 7], ['shower', 7]] as const);
  let accepts: EquipmentType[];
  let seatWidth: number | null = null;
  if (need === 'chair') {
    accepts = r() < 0.55 ? ['Manual wheelchair', 'Transport chair'] : ['Manual wheelchair'];
    seatWidth = weighted(r, [[15, 1], [16, 2], [17, 3], [18, 5], [19, 2], [20, 2], [21, 1], [22, 1]] as const);
  } else if (need === 'walk') {
    accepts = r() < 0.6 ? ['Rollator', 'Walker'] : r() < 0.5 ? ['Rollator'] : ['Walker'];
  } else if (need === 'knee') accepts = ['Knee scooter'];
  else accepts = ['Shower chair'];
  const weight = Math.round(Math.min(420, Math.max(95, 175 + (r() + r() + r() - 1.5) * 110)) / 5) * 5;
  const who = pick(r, INITIALS) + '.' + pick(r, INITIALS) + '.';
  const urgency = weighted<Urgency>(r, [[1, urg[0]], [2, urg[1]], [3, urg[2]]]);
  const waitingDays = Math.floor(r() * 40);
  const region = pick(r, towns);
  return { id: 'R-' + String(201 + idx), who, accepts, seatWidth, weight, urgency, waitingDays, region, open: true };
}

export function generateScenario(seed: number, cfg: ScenarioConfig): Scenario {
  const r = rng(seed);
  const spread = cfg.spread ?? 'regional';
  const towns = spread === 'compact' ? COMPACT_REGIONS : REGION_NAMES;
  const urg = cfg.urgencyWeights ?? DEFAULT_URGENCY;
  const pending = cfg.pendingShare ?? 0;
  const items = Array.from({ length: cfg.items }, (_, i) => makeItem(r, i, pending, towns));
  const requests = Array.from({ length: cfg.requests }, (_, i) => makeRequest(r, i, urg, towns));
  if (spread === 'wide') {
    // Separate stream so the main draws stay identical to 'regional'.
    const j = rng((seed ^ 0x9e3779b9) >>> 0);
    const jitter = (region: string) => {
      const c = REGIONS[region]!;
      // ±0.17° lat ≈ ±12 mi; longitude scaled for latitude ~35°.
      return { lat: c.lat + (j() - 0.5) * 0.34, lng: c.lng + (j() - 0.5) * 0.42 };
    };
    for (const it of items) it.location = jitter(it.region);
    for (const rq of requests) rq.location = jitter(rq.region);
  }
  return { seed, items, requests };
}
