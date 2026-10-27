import { isSeated, pairKey, SEAT_DEPTH_TOLERANCE_IN, SEAT_TOLERANCE_IN, type EngineItem, type EngineRequest } from './types';

/**
 * Hard compatibility constraints.
 *
 * A pair (item, request) may be assigned ONLY if every check passes. These are
 * the same rules as the original prototype, plus an optional coordinator veto:
 *   1. The item is staff-approved and available ("eligible").
 *   2. The request is open (active and verified).
 *   3. The item's type is one the request accepts.
 *   4. The item's weight limit is at least the weight it must support.
 *   5. For seated equipment, seat widths are known and differ by ≤ 1 inch.
 *   6. A coordinator has not rejected this specific pairing.
 *
 * These checks express logistical fit only. They are not a medical
 * suitability determination; trained staff make that decision.
 */
export type CheckKey = 'eligible' | 'open' | 'type' | 'weight' | 'seat' | 'veto' | 'seatDepth' | 'width' | 'fold' | 'handle' | 'brakes' | 'delivery' | 'travel';

export interface CheckResult {
  key: CheckKey;
  pass: boolean;
  label: string;
  detail: string;
}

export interface CompatibilityReport {
  compatible: boolean;
  checks: CheckResult[];
}

export function checkCompatibility(
  item: EngineItem,
  req: EngineRequest,
  vetoed?: ReadonlySet<string>,
  miles?: number,
  /** true when `miles` is a straight-line estimate rather than a routed road distance */
  estimated = true,
): CompatibilityReport {
  const checks: CheckResult[] = [];
  checks.push({
    key: 'eligible',
    pass: item.eligible,
    label: 'Staff-approved and available',
    detail: item.eligible ? 'Inspected, approved and not reserved' : 'Not approved, or not currently available',
  });
  checks.push({
    key: 'open',
    pass: req.open,
    label: 'Request open',
    detail: req.open ? 'Active and verified' : 'Not active or not verified',
  });
  const typeOk = req.accepts.includes(item.type);
  checks.push({
    key: 'type',
    pass: typeOk,
    label: 'Accepted equipment type',
    detail: typeOk ? `${item.type} is accepted` : `${item.type} is not in: ${req.accepts.join(', ')}`,
  });
  const weightOk = item.weightLimit >= req.weight;
  checks.push({
    key: 'weight',
    pass: weightOk,
    label: 'Weight capacity',
    detail: `Supports ${item.weightLimit} lb; needs ${req.weight} lb`,
  });
  if (isSeated(item.type)) {
    let seatOk = false;
    let detail: string;
    if (req.seatWidth == null || item.seatWidth == null) {
      detail = 'Seat width missing';
    } else {
      const diff = Math.abs(item.seatWidth - req.seatWidth);
      seatOk = diff <= SEAT_TOLERANCE_IN;
      detail = `Seat ${item.seatWidth}" vs needed ${req.seatWidth}" (difference ${diff}", limit ${SEAT_TOLERANCE_IN}")`;
    }
    checks.push({ key: 'seat', pass: seatOk, label: 'Seat width within 1 inch', detail });
  }
  for (const c of extendedChecks(item, req, miles, estimated)) checks.push(c);
  if (vetoed && vetoed.size) {
    const v = vetoed.has(pairKey(item.id, req.id));
    checks.push({
      key: 'veto',
      pass: !v,
      label: 'Not rejected by a coordinator',
      detail: v ? 'A coordinator rejected this exact pairing' : 'No rejection on record',
    });
  }
  return { compatible: checks.every((c) => c.pass), checks };
}

/**
 * Fast boolean version used when building cost matrices. Logic is identical
 * to the prototype's feasible() (see tests/unit/legacy-parity.test.ts).
 */
export function isCompatible(item: EngineItem, req: EngineRequest, vetoed?: ReadonlySet<string>): boolean {
  if (!item.eligible) return false;
  if (!req.open) return false;
  if (!req.accepts.includes(item.type)) return false;
  if (item.weightLimit < req.weight) return false;
  if (isSeated(item.type)) {
    if (req.seatWidth == null || item.seatWidth == null) return false;
    if (Math.abs(item.seatWidth - req.seatWidth) > SEAT_TOLERANCE_IN) return false;
  }
  if (vetoed && vetoed.has(pairKey(item.id, req.id))) return false;
  if (hasExtended(item, req) && extendedChecks(item, req, undefined).some((c) => !c.pass)) return false;
  return true;
}

/** True when either side uses any v3 attribute (fast path: legacy data never does). */
function hasExtended(item: EngineItem, req: EngineRequest): boolean {
  return (
    req.seatDepth != null ||
    req.maxOverallWidth != null ||
    !!req.needsFoldable ||
    req.handleHeight != null ||
    !!req.needsDelivery ||
    (item.type === 'Rollator' && item.brakesChecked !== true)
  );
}

/**
 * Mandatory physical and logistical requirements added in v3. A requirement
 * that cannot be verified because the item's attribute was never recorded
 * FAILS: the engine never recommends equipment it cannot show is compatible.
 * The travel-distance rule is evaluated separately by the optimizer (it needs
 * the distance), and only reported here when `miles` is supplied.
 */
export function extendedChecks(item: EngineItem, req: EngineRequest, miles: number | undefined, estimated = true): CheckResult[] {
  const out: CheckResult[] = [];
  // Safety-critical and conservative: a rollator is matchable only when its
  // brakes were explicitly recorded as passing inspection. "Not recorded" is
  // treated exactly like "failed" (tri-state: pass / fail / unknown).
  if (item.type === 'Rollator' && item.brakesChecked !== true) {
    out.push({
      key: 'brakes',
      pass: false,
      label: 'Brakes passed inspection',
      detail: item.brakesChecked === false ? 'Brakes failed inspection' : 'Brake check not recorded at inspection (treated as not passed)',
    });
  }
  if (req.seatDepth != null && isSeated(item.type)) {
    const ok = item.seatDepth != null && Math.abs(item.seatDepth - req.seatDepth) <= SEAT_DEPTH_TOLERANCE_IN;
    out.push({ key: 'seatDepth', pass: ok, label: `Seat depth within ${SEAT_DEPTH_TOLERANCE_IN} inches`, detail: item.seatDepth == null ? 'Seat depth not recorded for this item' : `Seat depth ${item.seatDepth}" vs needed ${req.seatDepth}"` });
  }
  if (req.maxOverallWidth != null) {
    const ok = item.overallWidth != null && item.overallWidth <= req.maxOverallWidth;
    out.push({ key: 'width', pass: ok, label: 'Fits through doorway', detail: item.overallWidth == null ? 'Overall width not recorded for this item' : `Overall width ${item.overallWidth}" vs doorway ${req.maxOverallWidth}"` });
  }
  if (req.needsFoldable) {
    out.push({ key: 'fold', pass: item.foldable === true, label: 'Folds', detail: item.foldable === true ? 'Item folds' : item.foldable === false ? 'Item does not fold' : 'Foldability not recorded' });
  }
  if (req.handleHeight != null && (item.type === 'Walker' || item.type === 'Rollator' || item.handleHeightMin != null)) {
    const ok = item.handleHeightMin != null && item.handleHeightMax != null && req.handleHeight >= item.handleHeightMin && req.handleHeight <= item.handleHeightMax;
    out.push({ key: 'handle', pass: ok, label: 'Handle height adjusts to fit', detail: item.handleHeightMin == null || item.handleHeightMax == null ? 'Handle-height range not recorded' : `Range ${item.handleHeightMin}–${item.handleHeightMax}" vs needed ${req.handleHeight}"` });
  }
  if (req.needsDelivery) {
    out.push({ key: 'delivery', pass: item.canDeliver === true, label: 'Can be delivered', detail: item.canDeliver ? 'Delivery available' : 'Pickup only; recipient needs delivery' });
  }
  if (miles !== undefined && req.maxTravelMiles != null && !item.canDeliver) {
    const ok = travelOk(item, req, miles, estimated);
    out.push({
      key: 'travel',
      pass: ok,
      label: 'Within travel range',
      detail: estimated
        ? `${miles.toFixed(1)} mi in a straight line; counted as up to ${(miles * ROAD_DETOUR_FACTOR).toFixed(1)} mi by road vs recipient limit ${req.maxTravelMiles} mi`
        : `${miles.toFixed(1)} mi by road vs recipient limit ${req.maxTravelMiles} mi`,
    });
  }
  return out;
}

/**
 * Roads are longer than the straight line. When no routed road distance is
 * available, the straight-line estimate is multiplied by this factor before it
 * is compared with a recipient's travel LIMIT, so an estimate is never taken as
 * proof that a limit is met. 1.4 is at the high end of typical road-network
 * circuity in the U.S.; a pair that only passes with a routed distance is
 * flagged for the coordinator to confirm. Preferences and costs still use the
 * unscaled estimate (the published benchmark has no travel limits).
 */
export const ROAD_DETOUR_FACTOR = 1.4;

/**
 * Travel rule: recipient's maximum pickup distance (waived when the item can be
 * delivered). `estimated` = the distance is a straight-line estimate.
 */
export function travelOk(item: EngineItem, req: EngineRequest, miles: number, estimated = false): boolean {
  if (req.maxTravelMiles == null || item.canDeliver) return true;
  return (estimated ? miles * ROAD_DETOUR_FACTOR : miles) <= req.maxTravelMiles;
}
