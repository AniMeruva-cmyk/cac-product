import { isSeated, pairKey, SEAT_TOLERANCE_IN, type EngineItem, type EngineRequest } from './types';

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
export type CheckKey = 'eligible' | 'open' | 'type' | 'weight' | 'seat' | 'veto';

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
  return true;
}
