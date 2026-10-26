import { pairKey, type EngineItem, type EngineOptions, type EngineRequest } from '@/lib/engine/types';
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
  };
}

export function engineInput(s: Pick<Snapshot, 'equipment' | 'requests' | 'vetoes'>, now: Date) {
  const items = s.equipment.map(toEngineItem);
  const requests = s.requests.map((r) => toEngineRequest(r, now));
  const opts: EngineOptions = { mode: 'v2', vetoedPairs: new Set(s.vetoes.map((v) => pairKey(v.equipmentId, v.requestId))) };
  return { items, requests, opts };
}
