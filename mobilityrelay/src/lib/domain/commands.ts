import { z } from '@/lib/zod';
import { computeMetrics, firstComeFirstServed, optimize } from '@/lib/engine';
import { checklistHasBrakes, evaluateChecklist } from './inspection';
import { checkCompatibility } from '@/lib/engine/compatibility';
import { pairMiles } from '@/lib/engine/allocate';
import { isSeated, type Urgency } from '@/lib/engine/types';
import { engineInput, toEngineItem, toEngineRequest, DAY_MS } from './engine-adapter';
import { equipmentInput, reasonInput, requestInput, reservationInput, type EquipmentInput, type RequestInput } from './schemas';
import {
  ACTIVE_HANDOFF_STATUSES,
  type AuditEntity,
  type Handoff,
  type HandoffStatus,
  type MatchRun,
  type Proposal,
  type RunMetrics,
  type Snapshot,
  type InspectionChecklist,
} from './types';

/**
 * Every change to MobilityRelay data is a Command applied by applyCommand().
 *
 * applyCommand is a PURE function: (snapshot, command, context) → new snapshot.
 * It validates input, enforces the state machines below, and appends an audit
 * event. The demo store persists the result in the browser; the Supabase
 * store sends the same command to Postgres functions that enforce the same
 * rules server-side (see supabase/migrations/0002_functions.sql).
 *
 * Equipment:  inspection pending → approved | rejected (never automatic)
 *             availability available ⇄ unavailable, available → withdrawn,
 *             available → reserved (handoff approved) → handed_off
 * Request:    active → reserved → fulfilled; active → cancelled | closed
 * Handoff:    (proposed) → approved → reserved → handed_off → completed
 *             approved | reserved → cancelled;  reserved → expired (time)
 */

export class DomainError extends Error {
  constructor(message: string, public readonly fields?: Record<string, string>) {
    super(message);
    this.name = 'DomainError';
  }
}

export type Command =
  | { type: 'equipment.create'; input: EquipmentInput }
  | { type: 'equipment.update'; id: string; input: EquipmentInput }
  | { type: 'equipment.inspect'; id: string; outcome: 'approved' | 'rejected' | 'needs_info'; notes: string; checklist?: InspectionChecklist }
  | { type: 'equipment.reopenInspection'; id: string; notes: string }
  | { type: 'equipment.setAvailability'; id: string; availability: 'available' | 'unavailable' | 'withdrawn'; reason: string }
  | { type: 'request.create'; input: RequestInput }
  | { type: 'request.update'; id: string; input: RequestInput }
  | { type: 'request.verify'; id: string }
  | { type: 'request.setUrgency'; id: string; urgency: Urgency }
  | { type: 'request.cancel'; id: string; reason: string }
  | { type: 'request.close'; id: string; reason: string }
  | { type: 'request.reopen'; id: string }
  | { type: 'match.run' }
  | { type: 'proposal.approve'; proposalId: string }
  | { type: 'proposal.reject'; proposalId: string; reason: string }
  | { type: 'proposal.unreject'; proposalId: string }
  | { type: 'override.approve'; equipmentId: string; requestId: string; reason: string }
  | { type: 'handoff.reserve'; id: string; days: number; pickupNote: string }
  | { type: 'handoff.handOff'; id: string }
  | { type: 'handoff.complete'; id: string }
  | { type: 'handoff.cancel'; id: string; reason: string }
  | { type: 'handoff.expireDue' };

export interface CommandContext {
  now: Date;
  actor: string;
  /** Optional road-distance lookup (see src/lib/routing). Absent = straight-line estimates. */
  distance?: import('@/lib/engine/types').EngineOptions['distance'];
}

export interface CommandResult {
  snapshot: Snapshot;
  message: string;
  /** Id of the main record created or changed, when useful to the UI. */
  id?: string;
}

const MAX_RUNS_KEPT = 15;
const MAX_AUDIT_KEPT = 1500;

function clone(s: Snapshot): Snapshot {
  return structuredClone(s);
}

function nextId(s: Snapshot, prefix: string, start: number): string {
  const n = (s.counters[prefix] ?? start) + 1;
  s.counters[prefix] = n;
  return `${prefix}-${n}`;
}

function audit(s: Snapshot, ctx: CommandContext, entity: AuditEntity, entityId: string, action: string, summary: string) {
  s.audit.push({ id: nextId(s, 'EV', 0), at: ctx.now.toISOString(), actor: ctx.actor, entity, entityId, action, summary });
  if (s.audit.length > MAX_AUDIT_KEPT) s.audit.splice(0, s.audit.length - MAX_AUDIT_KEPT);
}

function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.output<T> {
  const r = schema.safeParse(value);
  if (!r.success) {
    const fields: Record<string, string> = {};
    for (const i of r.error.issues) fields[i.path.join('.') || '_'] ??= i.message;
    throw new DomainError(Object.values(fields)[0] ?? 'Invalid input', fields);
  }
  return r.data;
}

function getEquipment(s: Snapshot, id: string) {
  const e = s.equipment.find((x) => x.id === id);
  if (!e) throw new DomainError(`Equipment ${id} not found`);
  return e;
}
function getRequest(s: Snapshot, id: string) {
  const r = s.requests.find((x) => x.id === id);
  if (!r) throw new DomainError(`Request ${id} not found`);
  return r;
}
function getHandoff(s: Snapshot, id: string) {
  const h = s.handoffs.find((x) => x.id === id);
  if (!h) throw new DomainError(`Handoff ${id} not found`);
  return h;
}
function findProposal(s: Snapshot, proposalId: string): { run: MatchRun; p: Proposal } {
  for (const run of s.matchRuns) {
    const p = run.proposals.find((x) => x.id === proposalId);
    if (p) return { run, p };
  }
  throw new DomainError(`Proposal ${proposalId} not found`);
}
export function activeHandoffFor(s: Snapshot, by: { equipmentId?: string; requestId?: string }): Handoff | undefined {
  return s.handoffs.find(
    (h) => ACTIVE_HANDOFF_STATUSES.includes(h.status) && ((by.equipmentId && h.equipmentId === by.equipmentId) || (by.requestId && h.requestId === by.requestId)),
  );
}

function transitionHandoff(s: Snapshot, ctx: CommandContext, h: Handoff, to: HandoffStatus, allowedFrom: HandoffStatus[], note: string) {
  if (!allowedFrom.includes(h.status)) {
    throw new DomainError(`Handoff ${h.id} is ${h.status.replace('_', ' ')}; it cannot move to ${to.replace('_', ' ')}.`);
  }
  h.status = to;
  h.history.push({ status: to, at: ctx.now.toISOString(), actor: ctx.actor, note });
}

function releaseHold(s: Snapshot, h: Handoff) {
  const e = s.equipment.find((x) => x.id === h.equipmentId);
  if (e && e.availability === 'reserved') e.availability = 'available';
  const r = s.requests.find((x) => x.id === h.requestId);
  if (r && r.status === 'reserved') r.status = 'active';
}

/** Mark proposals that can no longer be acted on as stale. */
function staleProposals(s: Snapshot, filter: (p: Proposal) => boolean) {
  for (const run of s.matchRuns) for (const p of run.proposals) if (p.status === 'proposed' && filter(p)) p.status = 'stale';
}

/** Shared safety check before any handoff is created (from a proposal or a manual override). */
function assertCanCreateHandoff(s: Snapshot, ctx: CommandContext, equipmentId: string, requestId: string) {
  const e = getEquipment(s, equipmentId);
  const r = getRequest(s, requestId);
  if (activeHandoffFor(s, { equipmentId })) throw new DomainError(`${equipmentId} is already in an active handoff.`);
  if (activeHandoffFor(s, { requestId })) throw new DomainError(`${requestId} already has an active handoff.`);
  const vetoed = new Set(s.vetoes.map((v) => `${v.equipmentId}>${v.requestId}`));
  const report = checkCompatibility(toEngineItem(e), toEngineRequest(r, ctx.now), vetoed);
  if (!report.compatible) {
    const failed = report.checks.filter((c) => !c.pass).map((c) => c.detail);
    throw new DomainError(`Cannot approve: the data changed since matching and this pair no longer qualifies (${failed.join('; ')}).`);
  }
  return { e, r };
}

function createHandoff(s: Snapshot, ctx: CommandContext, equipmentId: string, requestId: string, opts: { proposal?: Proposal; manual?: boolean; note: string }): Handoff {
  const { e, r } = assertCanCreateHandoff(s, ctx, equipmentId, requestId);
  const at = ctx.now.toISOString();
  const h: Handoff = {
    id: nextId(s, 'HO', 3000),
    proposalId: opts.proposal?.id ?? null,
    runId: opts.proposal?.runId ?? null,
    equipmentId,
    requestId,
    status: 'approved',
    miles: opts.proposal?.miles ?? pairMiles(toEngineItem(e), toEngineRequest(r, ctx.now), 'v2'),
    manualOverride: !!opts.manual,
    createdAt: at,
    reservedUntil: null,
    pickupNote: '',
    history: [
      ...(opts.proposal ? [{ status: 'proposed' as const, at: s.matchRuns.find((x) => x.id === opts.proposal!.runId)?.at ?? at, actor: 'Matching engine', note: `Proposed in ${opts.proposal.runId}` }] : []),
      { status: 'approved', at, actor: ctx.actor, note: opts.note },
    ],
  };
  s.handoffs.push(h);
  e.availability = 'reserved';
  r.status = 'reserved';
  staleProposals(s, (p) => p.equipmentId === equipmentId || p.requestId === requestId);
  return h;
}

function runMetrics(m: ReturnType<typeof computeMetrics>): RunMetrics {
  return { open: m.open, eligibleItems: m.eligibleItems, filled: m.filled, urgentFilled: m.urgentFilled, urgentTotal: m.urgentTotal, avgMiles: m.avgMiles };
}

/** Run the optimizer (and the baseline, for comparison) on current data. Pure apart from timing. */
export function buildMatchRun(s: Snapshot, ctx: CommandContext, id: string): MatchRun {
  const input = engineInput(s, ctx.now);
  const { items, requests } = input;
  const opts = ctx.distance ? { ...input.opts, distance: ctx.distance } : input.opts;
  const opt = optimize(items, requests, opts);
  const fcfs = firstComeFirstServed(items, requests, opts);
  return {
    id,
    at: ctx.now.toISOString(),
    actor: ctx.actor,
    mode: 'v2',
    fillReward: opt.fillReward,
    ms: opt.ms,
    proposals: opt.matches.map((m, k) => ({
      id: `${id}-P${k + 1}`,
      runId: id,
      equipmentId: m.itemId,
      requestId: m.requestId,
      miles: m.miles,
      cost: m.cost,
      status: 'proposed',
      decidedAt: null,
      decidedBy: null,
    })),
    unmatchedRequestIds: opt.unmatchedRequestIds,
    unusedEquipmentIds: opt.unusedItemIds,
    metrics: runMetrics(computeMetrics(opt, items, requests)),
    fcfsMetrics: runMetrics(computeMetrics(fcfs, items, requests)),
  };
}

export function expireDue(s: Snapshot, ctx: CommandContext): number {
  let n = 0;
  for (const h of s.handoffs) {
    if (h.status === 'reserved' && h.reservedUntil && new Date(h.reservedUntil) < ctx.now) {
      transitionHandoff(s, ctx, h, 'expired', ['reserved'], 'Reservation window ended without a handoff');
      releaseHold(s, h);
      audit(s, ctx, 'handoff', h.id, 'handoff.expired', `${h.id} expired; ${h.equipmentId} and ${h.requestId} released for matching`);
      n++;
    }
  }
  return n;
}

export function applyCommand(prev: Snapshot, cmd: Command, ctx: CommandContext): CommandResult {
  const s = clone(prev);
  const at = ctx.now.toISOString();
  switch (cmd.type) {
    case 'equipment.create': {
      const v = parse(equipmentInput, cmd.input);
      const id = nextId(s, 'EQ', 1000);
      s.equipment.push({
        id,
        type: v.type,
        description: v.description,
        condition: v.condition,
        weightCapacity: v.weightCapacity,
        seatWidth: v.seatWidth,
        region: v.region,
        location: v.location,
        inspection: 'pending',
        availability: 'available',
        receivedAt: v.receivedAt ?? at,
        notes: v.notes,
        createdAt: at,
        updatedAt: at,
        ...(v.specs ? { specs: v.specs } : {}),
      });
      audit(s, ctx, 'equipment', id, 'equipment.created', `Received ${id} (${v.type}); pending inspection`);
      return { snapshot: s, id, message: `Added ${id}. It stays out of matching until a coordinator inspects and approves it.` };
    }
    case 'equipment.update': {
      const e = getEquipment(s, cmd.id);
      if (e.availability === 'reserved' || e.availability === 'handed_off') throw new DomainError(`${e.id} is in a handoff; cancel the handoff before editing it.`);
      if (e.availability === 'withdrawn') throw new DomainError(`${e.id} was withdrawn and can no longer be edited.`);
      const v = parse(equipmentInput, cmd.input);
      const specChanged = v.type !== e.type || v.seatWidth !== e.seatWidth || v.weightCapacity !== e.weightCapacity || v.condition !== e.condition;
      const specChanged2 = canonicalSpecs(v.specs) !== canonicalSpecs(e.specs);
      Object.assign(e, { type: v.type, description: v.description, condition: v.condition, weightCapacity: v.weightCapacity, seatWidth: v.seatWidth, region: v.region, location: v.location, notes: v.notes, updatedAt: at });
      if (v.specs) e.specs = v.specs;
      let extra = '';
      if ((specChanged || specChanged2) && e.inspection === 'approved') {
        e.inspection = 'pending';
        s.inspections.push({ id: nextId(s, 'IN', 0), equipmentId: e.id, at, actor: ctx.actor, outcome: 'reopened', notes: 'Specifications changed; re-inspection required' });
        extra = ' Specifications changed, so it needs re-inspection before it can be matched.';
      }
      staleProposals(s, (p) => p.equipmentId === e.id);
      audit(s, ctx, 'equipment', e.id, 'equipment.updated', `Edited ${e.id}.${extra}`);
      return { snapshot: s, id: e.id, message: `Saved ${e.id}.${extra}` };
    }
    case 'equipment.inspect': {
      const e = getEquipment(s, cmd.id);
      if (e.inspection !== 'pending') throw new DomainError(`${e.id} is already ${e.inspection}. Reopen the inspection to change it.`);
      if (e.availability === 'withdrawn') throw new DomainError(`${e.id} was withdrawn.`);
      if (cmd.outcome === 'rejected' || cmd.outcome === 'needs_info') parse(reasonInput, cmd.notes);
      const verdict = evaluateChecklist(e.type, cmd.checklist);
      if (cmd.outcome === 'approved') {
        // A checklist, when given, must be complete and all-pass. Rollators can never be
        // approved without an explicit passing brake check (safety-critical, no default).
        if (cmd.checklist && !verdict.allPass)
          throw new DomainError(verdict.missing.length ? 'Answer every checklist item before approving.' : 'An item that fails a checklist check cannot be approved. Reject it or mark it as needing more information.');
        if (e.type === 'Rollator' && cmd.checklist?.brakes !== 'pass') throw new DomainError('Record a passing brake check before approving a rollator.');
      }
      if (cmd.outcome === 'needs_info') {
        s.inspections.push({ id: nextId(s, 'IN', 0), equipmentId: e.id, at, actor: ctx.actor, outcome: 'needs_info', notes: cmd.notes.trim(), ...(cmd.checklist ? { checklist: cmd.checklist } : {}) });
        audit(s, ctx, 'equipment', e.id, 'equipment.needs_info', `${e.id} needs more information: ${cmd.notes.trim()}`);
        return { snapshot: s, id: e.id, message: `${e.id} stays awaiting inspection until the missing information is provided.` };
      }
      e.inspection = cmd.outcome;
      if (cmd.outcome === 'approved' && cmd.checklist && checklistHasBrakes(e.type)) e.specs = { ...(e.specs ?? {}), brakesChecked: cmd.checklist.brakes === 'pass' };
      e.updatedAt = at;
      s.inspections.push({ id: nextId(s, 'IN', 0), equipmentId: e.id, at, actor: ctx.actor, outcome: cmd.outcome, notes: cmd.notes.trim(), ...(cmd.checklist ? { checklist: cmd.checklist } : {}) });
      audit(s, ctx, 'equipment', e.id, `equipment.${cmd.outcome}`, cmd.outcome === 'approved' ? `Approved ${e.id} after inspection` : `Rejected ${e.id}: ${cmd.notes.trim()}`);
      return {
        snapshot: s,
        id: e.id,
        message: cmd.outcome === 'approved' ? `Approved ${e.id}. It is now eligible for matching.` : `Rejected ${e.id}. It will never be matched.`,
      };
    }
    case 'equipment.reopenInspection': {
      const e = getEquipment(s, cmd.id);
      if (e.inspection === 'pending') throw new DomainError(`${e.id} is already pending inspection.`);
      if (e.availability !== 'available' && e.availability !== 'unavailable') throw new DomainError(`${e.id} is ${e.availability.replace('_', ' ')}; its inspection cannot be reopened.`);
      e.inspection = 'pending';
      e.updatedAt = at;
      s.inspections.push({ id: nextId(s, 'IN', 0), equipmentId: e.id, at, actor: ctx.actor, outcome: 'reopened', notes: cmd.notes.trim() });
      staleProposals(s, (p) => p.equipmentId === e.id);
      audit(s, ctx, 'equipment', e.id, 'equipment.reopened', `Reopened inspection for ${e.id}`);
      return { snapshot: s, id: e.id, message: `${e.id} is pending inspection again.` };
    }
    case 'equipment.setAvailability': {
      const e = getEquipment(s, cmd.id);
      if (e.availability === 'reserved' || e.availability === 'handed_off') throw new DomainError(`${e.id} is in a handoff; cancel the handoff first.`);
      if (e.availability === 'withdrawn') throw new DomainError(`${e.id} was already withdrawn.`);
      if (cmd.availability === e.availability) throw new DomainError(`${e.id} is already ${cmd.availability}.`);
      const from = e.availability;
      e.availability = cmd.availability;
      e.updatedAt = at;
      staleProposals(s, (p) => p.equipmentId === e.id);
      audit(s, ctx, 'equipment', e.id, `equipment.${cmd.availability}`, `${e.id}: ${from} → ${cmd.availability}${cmd.reason ? ` (${cmd.reason.trim()})` : ''}`);
      return { snapshot: s, id: e.id, message: `${e.id} marked ${cmd.availability}.` };
    }
    case 'request.create': {
      const v = parse(requestInput, cmd.input);
      const id = nextId(s, 'RQ', 2000);
      s.requests.push({
        id,
        pseudonym: v.pseudonym,
        acceptedTypes: v.acceptedTypes,
        weightRequirement: v.weightRequirement,
        seatWidth: v.acceptedTypes.some(isSeated) ? v.seatWidth : null,
        urgency: v.urgency,
        submittedAt: v.submittedAt ?? at,
        region: v.region,
        status: 'active',
        verification: v.verified ? 'verified' : 'unverified',
        notes: v.assisted ? `[Entered with staff assistance; consent confirmed] ${v.notes}`.trim().slice(0, 300) : v.notes,
        createdAt: at,
        updatedAt: at,
        ...(v.needs ? { needs: v.needs } : {}),
      });
      audit(s, ctx, 'request', id, 'request.created', `Created ${id} (${v.verified ? 'verified' : 'awaiting verification'})${v.assisted ? '; entered by staff with the person’s consent' : ''}`);
      return { snapshot: s, id, message: v.verified ? `Added ${id}. It will be included in the next matching run.` : `Added ${id}. Verify it to include it in matching.` };
    }
    case 'request.update': {
      const r = getRequest(s, cmd.id);
      if (r.status !== 'active') throw new DomainError(`${r.id} is ${r.status}; only active requests can be edited.`);
      const v = parse(requestInput, cmd.input);
      Object.assign(r, {
        pseudonym: v.pseudonym,
        acceptedTypes: v.acceptedTypes,
        weightRequirement: v.weightRequirement,
        seatWidth: v.acceptedTypes.some(isSeated) ? v.seatWidth : null,
        urgency: v.urgency,
        region: v.region,
        notes: v.notes,
        updatedAt: at,
      });
      if (v.needs) r.needs = v.needs;
      staleProposals(s, (p) => p.requestId === r.id);
      audit(s, ctx, 'request', r.id, 'request.updated', `Edited ${r.id}`);
      return { snapshot: s, id: r.id, message: `Saved ${r.id}.` };
    }
    case 'request.verify': {
      const r = getRequest(s, cmd.id);
      if (r.verification === 'verified') throw new DomainError(`${r.id} is already verified.`);
      r.verification = 'verified';
      r.updatedAt = at;
      audit(s, ctx, 'request', r.id, 'request.verified', `Verified ${r.id}`);
      return { snapshot: s, id: r.id, message: `Verified ${r.id}. It is now eligible for matching.` };
    }
    case 'request.setUrgency': {
      const r = getRequest(s, cmd.id);
      if (r.status !== 'active') throw new DomainError(`${r.id} is ${r.status}; urgency can only change on active requests.`);
      if (![1, 2, 3].includes(cmd.urgency)) throw new DomainError('Urgency must be 1, 2 or 3.');
      const from = r.urgency;
      r.urgency = cmd.urgency;
      r.updatedAt = at;
      staleProposals(s, (p) => p.requestId === r.id);
      audit(s, ctx, 'request', r.id, 'request.prioritized', `${r.id} urgency ${from} → ${cmd.urgency}`);
      return { snapshot: s, id: r.id, message: `Updated urgency for ${r.id}. Rerun matching to see the effect.` };
    }
    case 'request.cancel':
    case 'request.close': {
      const r = getRequest(s, cmd.id);
      if (r.status !== 'active') throw new DomainError(`${r.id} is ${r.status}; cancel its handoff first if one is active.`);
      parse(reasonInput, cmd.reason);
      const to = cmd.type === 'request.cancel' ? 'cancelled' : 'closed';
      r.status = to;
      r.updatedAt = at;
      staleProposals(s, (p) => p.requestId === r.id);
      audit(s, ctx, 'request', r.id, `request.${to}`, `${r.id} ${to}: ${cmd.reason.trim()}`);
      return { snapshot: s, id: r.id, message: `${r.id} ${to}.` };
    }
    case 'request.reopen': {
      const r = getRequest(s, cmd.id);
      if (r.status !== 'cancelled' && r.status !== 'closed') throw new DomainError(`${r.id} is ${r.status}; only cancelled or closed requests can be reopened.`);
      r.status = 'active';
      r.updatedAt = at;
      audit(s, ctx, 'request', r.id, 'request.reopened', `Reopened ${r.id}`);
      return { snapshot: s, id: r.id, message: `Reopened ${r.id}.` };
    }
    case 'match.run': {
      expireDue(s, ctx);
      const id = nextId(s, 'RUN', 0);
      staleProposals(s, () => true);
      const run = buildMatchRun(s, ctx, id);
      s.matchRuns.push(run);
      if (s.matchRuns.length > MAX_RUNS_KEPT) s.matchRuns.splice(0, s.matchRuns.length - MAX_RUNS_KEPT);
      audit(
        s,
        ctx,
        'match_run',
        id,
        'match.run',
        `${id}: ${run.metrics.filled} of ${run.metrics.open} requests proposed (first-come baseline: ${run.fcfsMetrics.filled}); ${run.ms.toFixed(1)} ms`,
      );
      return { snapshot: s, id, message: `Matching complete: ${run.metrics.filled} proposed assignments for ${run.metrics.open} open requests.` };
    }
    case 'proposal.approve': {
      const { run, p } = findProposal(s, cmd.proposalId);
      if (p.status !== 'proposed') throw new DomainError(`This proposal is ${p.status}. Rerun matching to get current proposals.`);
      const latest = s.matchRuns[s.matchRuns.length - 1];
      if (!latest || latest.id !== run.id) throw new DomainError('This proposal is from an older run. Rerun matching first.');
      const h = createHandoff(s, ctx, p.equipmentId, p.requestId, { proposal: p, note: 'Approved from optimizer proposal' });
      p.status = 'approved';
      p.decidedAt = at;
      p.decidedBy = ctx.actor;
      audit(s, ctx, 'handoff', h.id, 'handoff.approved', `Approved ${p.equipmentId} → ${p.requestId} (${h.id}); item held`);
      return { snapshot: s, id: h.id, message: `Approved ${p.equipmentId} for ${p.requestId}. ${h.id} created and the item is held.` };
    }
    case 'proposal.reject': {
      const { p } = findProposal(s, cmd.proposalId);
      if (p.status !== 'proposed') throw new DomainError(`This proposal is ${p.status}.`);
      const reason = parse(reasonInput, cmd.reason);
      p.status = 'rejected';
      p.decidedAt = at;
      p.decidedBy = ctx.actor;
      s.vetoes.push({ equipmentId: p.equipmentId, requestId: p.requestId, at, actor: ctx.actor, reason });
      audit(s, ctx, 'proposal', p.id, 'proposal.rejected', `Rejected pairing ${p.equipmentId} → ${p.requestId}: ${reason}. Excluded from future runs.`);
      return { snapshot: s, id: p.id, message: `Rejected ${p.equipmentId} → ${p.requestId}. This pairing is excluded from future runs.` };
    }
    case 'proposal.unreject': {
      const { p } = findProposal(s, cmd.proposalId);
      if (p.status !== 'rejected') throw new DomainError('Only rejected proposals can be restored.');
      s.vetoes = s.vetoes.filter((v) => !(v.equipmentId === p.equipmentId && v.requestId === p.requestId));
      p.status = 'proposed';
      p.decidedAt = null;
      p.decidedBy = null;
      audit(s, ctx, 'proposal', p.id, 'proposal.restored', `Undid rejection of ${p.equipmentId} → ${p.requestId}`);
      return { snapshot: s, id: p.id, message: 'Rejection undone.' };
    }
    case 'override.approve': {
      const reason = parse(reasonInput, cmd.reason);
      const h = createHandoff(s, ctx, cmd.equipmentId, cmd.requestId, { manual: true, note: `Manual override: ${reason}` });
      audit(s, ctx, 'handoff', h.id, 'handoff.override', `Manual override ${cmd.equipmentId} → ${cmd.requestId} (${h.id}): ${reason}`);
      return { snapshot: s, id: h.id, message: `Manual assignment approved as ${h.id}.` };
    }
    case 'handoff.reserve': {
      const h = getHandoff(s, cmd.id);
      const v = parse(reservationInput, { days: cmd.days, pickupNote: cmd.pickupNote });
      transitionHandoff(s, ctx, h, 'reserved', ['approved'], v.pickupNote || `Held for ${v.days} day(s)`);
      h.reservedUntil = new Date(ctx.now.getTime() + v.days * DAY_MS).toISOString();
      h.pickupNote = v.pickupNote;
      audit(s, ctx, 'handoff', h.id, 'handoff.reserved', `${h.id} reserved until ${h.reservedUntil.slice(0, 10)}`);
      return { snapshot: s, id: h.id, message: `${h.id} reserved for ${v.days} day(s).` };
    }
    case 'handoff.handOff': {
      expireDue(s, ctx);
      const h = getHandoff(s, cmd.id);
      transitionHandoff(s, ctx, h, 'handed_off', ['reserved'], 'Equipment handed to recipient');
      const e = getEquipment(s, h.equipmentId);
      e.availability = 'handed_off';
      e.updatedAt = at;
      audit(s, ctx, 'handoff', h.id, 'handoff.handed_off', `${h.equipmentId} handed off for ${h.requestId}`);
      return { snapshot: s, id: h.id, message: `Recorded handoff of ${h.equipmentId}.` };
    }
    case 'handoff.complete': {
      const h = getHandoff(s, cmd.id);
      transitionHandoff(s, ctx, h, 'completed', ['handed_off'], 'Follow-up confirmed');
      const r = getRequest(s, h.requestId);
      r.status = 'fulfilled';
      r.updatedAt = at;
      audit(s, ctx, 'handoff', h.id, 'handoff.completed', `${h.id} completed; ${h.requestId} fulfilled`);
      return { snapshot: s, id: h.id, message: `${h.id} completed. ${h.requestId} is fulfilled.` };
    }
    case 'handoff.cancel': {
      const h = getHandoff(s, cmd.id);
      const reason = parse(reasonInput, cmd.reason);
      transitionHandoff(s, ctx, h, 'cancelled', ['approved', 'reserved'], reason);
      releaseHold(s, h);
      audit(s, ctx, 'handoff', h.id, 'handoff.cancelled', `${h.id} cancelled: ${reason}. ${h.equipmentId} and ${h.requestId} released.`);
      return { snapshot: s, id: h.id, message: `${h.id} cancelled. The item and request are available for matching again.` };
    }
    case 'handoff.expireDue': {
      const n = expireDue(s, ctx);
      return { snapshot: s, message: n ? `${n} reservation(s) expired and were released.` : 'No reservations were due to expire.' };
    }
  }
}

/** Stable comparison of optional specs: null, undefined and missing keys are equivalent. */
function canonicalSpecs(o: object | undefined | null): string {
  if (!o) return '{}';
  const entries = Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '');
  entries.sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify(entries);
}
