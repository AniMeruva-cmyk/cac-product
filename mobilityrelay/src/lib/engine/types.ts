/**
 * Core types for the MobilityRelay matching engine.
 *
 * The engine is deliberately independent of the database, React and the
 * browser: every function in src/lib/engine is a pure function of its inputs
 * (except for timing measurements), so it can be unit-tested and reused by the
 * demo store, the Supabase store, the comparison page and the evidence lab.
 */

export const EQUIPMENT_TYPES = [
  'Manual wheelchair',
  'Transport chair',
  'Rollator',
  'Walker',
  'Knee scooter',
  'Shower chair',
] as const;
export type EquipmentType = (typeof EQUIPMENT_TYPES)[number];

/** Seated equipment uses the seat-width constraint. */
export const SEATED_TYPES: ReadonlySet<EquipmentType> = new Set<EquipmentType>(['Manual wheelchair', 'Transport chair']);
export const isSeated = (t: EquipmentType): boolean => SEATED_TYPES.has(t);

export type Urgency = 1 | 2 | 3;
export const URGENCY_LABEL: Record<Urgency, string> = { 1: 'Routine', 2: 'Soon', 3: 'Urgent' };

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** An equipment item as the engine sees it. */
export interface EngineItem {
  id: string;
  type: EquipmentType;
  /** Inches; required for seated types, null otherwise. */
  seatWidth: number | null;
  /** Maximum supported user weight in pounds. */
  weightLimit: number;
  /** Named pickup region (town). */
  region: string;
  /** Optional precise coordinates. When absent the region centroid is used. */
  location?: GeoPoint | null;
  /** True only when staff-approved AND currently available. */
  eligible: boolean;
  // ---- Optional extended attributes (v3). Absent = not recorded. ----
  /** Seat depth in inches (seated equipment). */
  seatDepth?: number | null;
  /** Overall open width in inches (must fit through the recipient's narrowest doorway). */
  overallWidth?: number | null;
  foldable?: boolean | null;
  /** Adjustable handle-height range in inches (walkers, rollators). */
  handleHeightMin?: number | null;
  handleHeightMax?: number | null;
  wheels?: number | null;
  /** Rollators: brakes checked at inspection. `false` makes the item ineligible. */
  brakesChecked?: boolean | null;
  condition?: Condition | null;
  /** Donor or organization can deliver the item. */
  canDeliver?: boolean | null;
}

export const CONDITION_RANK: Record<Condition, number> = { 'Like new': 3, Good: 2, Fair: 1, Poor: 0 };
export type Condition = 'Like new' | 'Good' | 'Fair' | 'Poor';

/** Allowed |item seat depth − requested seat depth| in inches. */
export const SEAT_DEPTH_TOLERANCE_IN = 2;

/** A recipient request as the engine sees it. */
export interface EngineRequest {
  id: string;
  accepts: EquipmentType[];
  /** Inches; needed when any accepted type is seated. */
  seatWidth: number | null;
  /** Weight the equipment must support, in pounds. */
  weight: number;
  urgency: Urgency;
  /** Whole days since the request was submitted. */
  waitingDays: number;
  region: string;
  location?: GeoPoint | null;
  /** True only when the request is active and verified (open for matching). */
  open: boolean;
  // ---- Optional extended requirements (v3). Absent = no requirement. ----
  /** Needed seat depth in inches (±2 in). */
  seatDepth?: number | null;
  /** Narrowest doorway or passage in inches: item overall width must not exceed it. */
  maxOverallWidth?: number | null;
  /** Must fold (e.g. for car transport). */
  needsFoldable?: boolean | null;
  /** Needed handle height in inches: must fall within the item's adjustable range. */
  handleHeight?: number | null;
  /** Recipient cannot travel; the item must be deliverable. */
  needsDelivery?: boolean | null;
  /** Farthest the recipient can travel to pick up (miles). Ignored when the item can be delivered. */
  maxTravelMiles?: number | null;
  /** Soft preferences: unmet preferences add a small penalty but never block a match. */
  prefs?: RequestPreferences | null;
  /** Days until the equipment is needed (e.g. a discharge date). Sooner = higher priority. */
  daysUntilNeeded?: number | null;
}

export interface RequestPreferences {
  preferredType?: EquipmentType | null;
  minCondition?: Condition | null;
  wantsFoldable?: boolean | null;
  wheels?: number | null;
}

export interface Weights {
  /** Reward for filling any request. Must dominate every other term. */
  match: number;
  /** Reward per urgency level (1–3). */
  urgency: number;
  /** Reward per day waiting. */
  waiting: number;
  /** Penalty per mile of straight-line distance. */
  mile: number;
  /** Penalty per inch of seat-width difference. */
  seatInch: number;
  /** Penalty per unmet soft preference (v3; treated as 15 when omitted). */
  preference?: number;
  /** Reward per day sooner than 14 days that the equipment is needed (v3; treated as 10 when omitted). */
  deadline?: number;
}

export const DEFAULT_PREFERENCE_PENALTY = 15;
export const DEFAULT_DEADLINE_REWARD = 10;

/** The original prototype's weights. Never change these silently. */
export const LEGACY_WEIGHTS: Readonly<Weights> = Object.freeze({ match: 100000, urgency: 120, waiting: 2, mile: 1, seatInch: 4 });
/** Allowed |item seat width − requested seat width| in inches. */
export const SEAT_TOLERANCE_IN = 1;

export type EngineMode = 'legacy' | 'v2';

export interface EngineOptions {
  /**
   * 'legacy' reproduces the original prototype exactly (input order, fixed
   * 100,000 fill reward, region-centroid distance with unknown regions = 0).
   * 'v2' adds canonical ordering, an adaptive fill reward that provably keeps
   * "fill the most requests" as the first priority at any problem size, and
   * coordinate-based distance. See docs/ALGORITHM_EXPLANATION.md.
   */
  mode?: EngineMode;
  weights?: Weights;
  /** Pairs a coordinator has rejected, as `${itemId}>${requestId}`. Treated as incompatible. */
  vetoedPairs?: ReadonlySet<string>;
  /**
   * Optional routed distance provider (v2/v3 only). Return undefined to fall back
   * to the straight-line estimate. Used when a routing service is configured.
   */
  distance?: (item: EngineItem, req: EngineRequest) => { miles: number; estimated: boolean } | undefined;
}

export interface CostBreakdown {
  fillReward: number;
  /** v3: reward for a near deadline (0 when none). */
  deadlineReward?: number;
  /** v3: penalty for unmet soft preferences (0 when none). */
  preferencePenalty?: number;
  /** v3: names of unmet / met soft preferences. */
  prefsMet?: string[];
  prefsUnmet?: string[];
  /** True when distance is a straight-line estimate rather than a routed road distance. */
  distanceEstimated?: boolean;
  urgencyReward: number;
  waitingReward: number;
  distancePenalty: number;
  fitPenalty: number;
  /** total = −(fill + urgency + waiting) + distance + fit. Lower is better. */
  total: number;
  miles: number;
  seatDiff: number;
}

export interface MatchRecord {
  itemId: string;
  requestId: string;
  miles: number;
  cost: CostBreakdown;
}

export interface AllocationResult {
  method: 'optimized' | 'fcfs';
  mode: EngineMode;
  matches: MatchRecord[];
  unmatchedRequestIds: string[];
  unusedItemIds: string[];
  /** Fill reward actually used (v2 may raise it for large problems). */
  fillReward: number;
  /** Size of the square cost matrix (0 for FCFS). */
  matrixSize: number;
  ms: number;
}

export const pairKey = (itemId: string, requestId: string): string => `${itemId}>${requestId}`;
