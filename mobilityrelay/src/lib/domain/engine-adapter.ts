import { LEGACY_WEIGHTS, pairKey, type EngineItem, type EngineOptions, type EngineRequest } from '@/lib/engine/types';
import type { Equipment, RecipientRequest, Snapshot } from './types';

/**
 * Translate stored records into the engine's view of the world.
 *
 * This is the single place that decides what is matchable:
 *  - equipment: inspection === 'approved' AND availability === 'available'
 *  - requests:  status === 'active' AND verification === 'verified'
 * Pending, rejected, reserved, handed-off, unavailable and withdrawn items can
 * therefore never reach the optimizer.
 */
export const DAY_MS = 86_400_000;

export function waitingDays(submittedAt: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(submittedAt).getTime()) / DAY_MS));
}

export function isMatchableEquipment(e: Equipment): boolean {
  return e.inspection === 'approved' && e.availability === 'available';
}
export function isMatchableRequest(r: RecipientRequest): boolean {
  return r.status === 'active' && r.verification === 'verified';
}

export function toEngineItem(e: Equipment): EngineItem {
  return {
    id: e.id,
    type: e.type,
    seatWidth: e.seatWidth,
    weightLimit: e.weightCapacity,
    region: e.region,
    location: e.location,
    eligible: isMatchableEquipment(e),
    ...(e.specs
      ? {
          seatDepth: e.specs.seatDepth ?? null,
          overallWidth: e.specs.overallWidth ?? null,
          foldable: e.specs.foldable ?? null,
          handleHeightMin: e.specs.handleHeightMin ?? null,
          handleHeightMax: e.specs.handleHeightMax ?? null,
          wheels: e.specs.wheels ?? null,
          brakesChecked: e.specs.brakesChecked ?? null,
          canDeliver: e.specs.canDeliver ?? null,
        }
      : {}),
    condition: e.condition,
  };
}

export function toEngineRequest(r: RecipientRequest, now: Date): EngineRequest {
  return {
    id: r.id,
    accepts: r.acceptedTypes,
    seatWidth: r.seatWidth,
    weight: r.weightRequirement,
    urgency: r.urgency,
    waitingDays: waitingDays(r.submittedAt, now),
    region: r.region,
    location: null,
    open: isMatchableRequest(r),
    ...(r.needs
      ? {
          seatDepth: r.needs.seatDepth ?? null,
          maxOverallWidth: r.needs.maxOverallWidth ?? null,
          needsFoldable: r.needs.needsFoldable ?? null,
          handleHeight: r.needs.handleHeight ?? null,
          needsDelivery: r.needs.needsDelivery ?? null,
          maxTravelMiles: r.needs.maxTravelMiles ?? null,
          prefs: r.needs.prefs ?? null,
          daysUntilNeeded: r.needs.neededBy ? Math.ceil((new Date(r.needs.neededBy).getTime() - now.getTime()) / DAY_MS) : null,
        }
      : {}),
  };
}

export function engineInput(s: Pick<Snapshot, 'equipment' | 'requests' | 'vetoes'> & { org?: Snapshot['org'] }, now: Date) {
  const items = s.equipment.map(toEngineItem);
  const requests = s.requests.map((r) => toEngineRequest(r, now));
  const opts: EngineOptions = {
    mode: 'v2',
    vetoedPairs: new Set(s.vetoes.map((v) => pairKey(v.equipmentId, v.requestId))),
    ...(s.org?.weights ? { weights: { ...LEGACY_WEIGHTS, ...s.org.weights, match: LEGACY_WEIGHTS.match } } : {}),
  };
  return { items, requests, opts };
}
