import { isMatchableEquipment, isMatchableRequest, waitingDays } from './engine-adapter';
import { ACTIVE_HANDOFF_STATUSES, type EquipmentType, type MatchRun, type Snapshot } from './types';
import { EQUIPMENT_TYPES } from '@/lib/engine/types';

/** Dashboard figures, all computed from the current snapshot. */
export function dashboardMetrics(s: Snapshot, now: Date) {
  const approvedAvailable = s.equipment.filter(isMatchableEquipment);
  const pending = s.equipment.filter((e) => e.inspection === 'pending' && e.availability !== 'withdrawn');
  const activeReqs = s.requests.filter((r) => r.status === 'active');
  const matchableReqs = s.requests.filter(isMatchableRequest);
  const unverified = activeReqs.filter((r) => r.verification === 'unverified');
  const latest = latestRun(s);
  const openProposals = latest ? latest.proposals.filter((p) => p.status === 'proposed') : [];
  const activeHandoffs = s.handoffs.filter((h) => ACTIVE_HANDOFF_STATUSES.includes(h.status));
  const completed = s.handoffs.filter((h) => h.status === 'completed');
  const highPriority = matchableReqs
    .filter((r) => r.urgency === 3)
    .map((r) => ({ ...r, waiting: waitingDays(r.submittedAt, now) }))
    .sort((a, b) => b.waiting - a.waiting);
  // Utilization: share of approved (non-rejected, non-withdrawn) inventory that is reserved or handed off.
  const inService = s.equipment.filter((e) => e.inspection === 'approved' && e.availability !== 'withdrawn');
  const placed = inService.filter((e) => e.availability === 'reserved' || e.availability === 'handed_off');
  const byType = EQUIPMENT_TYPES.map((t: EquipmentType) => ({
    type: t,
    available: approvedAvailable.filter((e) => e.type === t).length,
    demand: matchableReqs.filter((r) => r.acceptedTypes.includes(t)).length,
  }));
  return {
    approvedAvailable: approvedAvailable.length,
    pendingInspection: pending.length,
    activeRequests: activeReqs.length,
    matchableRequests: matchableReqs.length,
    unverifiedRequests: unverified.length,
    openProposals: openProposals.length,
    activeHandoffs: activeHandoffs.length,
    completedHandoffs: completed.length,
    highPriority,
    utilization: inService.length ? placed.length / inService.length : 0,
    inService: inService.length,
    placed: placed.length,
    byType,
    latest,
  };
}

export function latestRun(s: Snapshot): MatchRun | undefined {
  return s.matchRuns[s.matchRuns.length - 1];
}

/** True when equipment or requests changed after the latest run (so its proposals may be outdated). */
export function runIsOutdated(s: Snapshot): boolean {
  const run = latestRun(s);
  if (!run) return false;
  const releasing = new Set(['handoff.cancelled', 'handoff.expired', 'handoff.override']);
  return s.audit.some((a) => a.at > run.at && (a.entity === 'equipment' || a.entity === 'request' || releasing.has(a.action)));
}
