import { signPhotos } from '@/lib/supabase/client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { applyCommand, buildMatchRun, DomainError, type Command, type CommandContext, type CommandResult } from '@/lib/domain/commands';
import { engineInput } from '@/lib/domain/engine-adapter';
import { cachedDistance, configuredProvider, prefetchRoutes, sharedRouteCache, type PrefetchReport } from '@/lib/routing';
import type { AuditEvent, Equipment, Handoff, Inspection, MatchRun, Proposal, RecipientRequest, Snapshot, Veto } from '@/lib/domain/types';
import type { SupabaseConfig } from '@/lib/supabase/config';
import type { DataStore } from './store';
import type { WorkspaceUser } from './workspace';

/* eslint-disable @typescript-eslint/no-explicit-any */

let client: SupabaseClient | null = null;
export function getSupabaseClient(cfg: SupabaseConfig): SupabaseClient {
  if (!client) client = createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}

const mapEquipment = (r: any): Equipment => ({
  id: r.id,
  type: r.type,
  description: r.description,
  condition: r.condition,
  weightCapacity: r.weight_capacity,
  seatWidth: r.seat_width,
  region: r.region,
  location: r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : null,
  inspection: r.inspection,
  availability: r.availability,
  receivedAt: r.received_at,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  donorLinked: !!r.donor_user_id,
  specs: {
    brand: r.brand ?? '',
    model: r.model ?? '',
    seatDepth: r.seat_depth,
    overallWidth: r.overall_width,
    foldable: r.foldable,
    handleHeightMin: r.handle_height_min,
    handleHeightMax: r.handle_height_max,
    wheels: r.wheels,
    brakesChecked: r.brakes_checked,
    canDeliver: r.can_deliver,
    availableFrom: r.available_from,
  },
});
const mapRequest = (r: any): RecipientRequest => ({
  id: r.id,
  pseudonym: r.pseudonym,
  acceptedTypes: r.accepted_types,
  weightRequirement: r.weight_requirement,
  seatWidth: r.seat_width,
  urgency: r.urgency,
  submittedAt: r.submitted_at,
  region: r.region,
  status: r.status,
  verification: r.verification,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  recipientLinked: !!r.recipient_user_id,
  needs: {
    seatDepth: r.seat_depth,
    maxOverallWidth: r.max_overall_width,
    needsFoldable: r.needs_foldable,
    handleHeight: r.handle_height,
    needsDelivery: r.needs_delivery,
    maxTravelMiles: r.max_travel_miles,
    neededBy: r.needed_by,
    prefs: r.prefs,
  },
});

/**
 * Hosted Organization Workspace store.
 *
 * Reads come straight from tables (filtered by Row Level Security). Writes go
 * through the mr_* Postgres functions, which repeat every validation and
 * state-machine rule on the server. Before calling the server we "dry-run"
 * the same pure command locally so the coordinator gets instant, identical
 * error messages; the server remains the authority.
 */
export class SupabaseStore implements DataStore {
  readonly kind = 'supabase' as const;
  private cache: Snapshot | null = null;
  /** Result of the last road-distance prefetch (null when no routing provider is configured). */
  lastRouting: PrefetchReport | null = null;
  constructor(
    private readonly sb: SupabaseClient,
    private readonly orgId: string,
    private readonly actor: string,
    private readonly publicUrl: string = '',
  ) {}

  async load(): Promise<Snapshot> {
    const org = this.orgId;
    const q = (t: string, order?: string, asc = true) => {
      let b = this.sb.from(t).select('*').eq('org_id', org);
      if (order) b = b.order(order, { ascending: asc });
      return b;
    };
    const photosQ = this.sb.from('equipment_photos').select('equipment_id,path').eq('org_id', org);
    const [o, eq, ins, rq, runs, props, vet, ho, au, ph] = await Promise.all([
      this.sb.from('organizations').select('id,name,is_demo,weights,verification_status').eq('id', org).single(),
      q('equipment', 'id'),
      q('inspections', 'at'),
      q('requests', 'id'),
      q('match_runs', 'seq'),
      q('proposed_matches', 'id'),
      q('vetoes'),
      q('handoffs', 'id'),
      this.sb.from('audit_events').select('*').eq('org_id', org).order('id', { ascending: false }).limit(800),
      photosQ,
    ]);
    // Private bucket (0005): staff read photos through short-lived signed URLs.
    const signed = await signPhotos(this.sb, (ph.data ?? []).map((p: { path: string }) => p.path)).catch(() => ({}) as Record<string, string>);
    const photos = new Map<string, string[]>();
    for (const p of ph.data ?? []) if (signed[p.path]) photos.set(p.equipment_id, [...(photos.get(p.equipment_id) ?? []), signed[p.path]!]);
    for (const r of [o, eq, ins, rq, runs, props, vet, ho, au]) if (r.error) throw new DomainError(`Could not load data: ${r.error.message}`);
    const proposalsByRun = new Map<string, Proposal[]>();
    for (const p of props.data ?? []) {
      const list = proposalsByRun.get(p.run_id) ?? [];
      list.push({ id: p.id, runId: p.run_id, equipmentId: p.equipment_id, requestId: p.request_id, miles: p.miles, cost: p.cost, status: p.status, decidedAt: p.decided_at, decidedBy: p.decided_by });
      proposalsByRun.set(p.run_id, list);
    }
    const num = (id: string) => Number(id.split('-P')[1] ?? 0);
    const matchRuns: MatchRun[] = (runs.data ?? []).map((r: any) => ({
      id: r.id,
      at: r.at,
      actor: r.actor,
      mode: r.mode,
      fillReward: r.fill_reward,
      ms: r.ms,
      proposals: (proposalsByRun.get(r.id) ?? []).sort((a, b) => num(a.id) - num(b.id)),
      unmatchedRequestIds: r.unmatched_request_ids,
      unusedEquipmentIds: r.unused_equipment_ids,
      metrics: r.metrics,
      fcfsMetrics: r.fcfs_metrics,
    }));
    const snapshot: Snapshot = {
      schemaVersion: 1,
      org: { id: o.data!.id, name: o.data!.name, isDemo: o.data!.is_demo, weights: o.data!.weights, verificationStatus: o.data!.verification_status },
      equipment: (eq.data ?? []).map((r: any) => ({ ...mapEquipment(r), photos: photos.get(r.id) ?? [] })),
      inspections: (ins.data ?? []).map((i: any): Inspection => ({ id: i.id, equipmentId: i.equipment_id, at: i.at, actor: i.actor, outcome: i.outcome, notes: i.notes, ...(i.checklist ? { checklist: i.checklist } : {}) })),
      requests: (rq.data ?? []).map(mapRequest),
      matchRuns,
      handoffs: (ho.data ?? []).map(
        (h: any): Handoff => ({
          id: h.id,
          proposalId: h.proposal_id,
          runId: h.run_id,
          equipmentId: h.equipment_id,
          requestId: h.request_id,
          status: h.status,
          miles: h.miles,
          manualOverride: h.manual_override,
          createdAt: h.created_at,
          reservedUntil: h.reserved_until,
          pickupNote: h.pickup_note,
          history: h.history,
        }),
      ),
      vetoes: (vet.data ?? []).map((v: any): Veto => ({ equipmentId: v.equipment_id, requestId: v.request_id, at: v.at, actor: v.actor, reason: v.reason })),
      audit: (au.data ?? []).reverse().map((a: any): AuditEvent => ({ id: `EV-${a.id}`, at: a.at, actor: a.actor, entity: a.entity, entityId: a.entity_id, action: a.action, summary: a.summary })),
      counters: {},
      seededAt: o.data!.id,
    };
    this.cache = snapshot;
    return snapshot;
  }

  private async rpc(fn: string, args: Record<string, unknown>): Promise<string | number | null> {
    const { data, error } = await this.sb.rpc(fn, args);
    if (error) throw new DomainError(error.message);
    return data as string | number | null;
  }

  async dispatch(cmd: Command): Promise<CommandResult> {
    const current = this.cache ?? (await this.load());
    const ctx: CommandContext = { now: new Date(), actor: this.actor };
    const dry = applyCommand(current, cmd, ctx); // throws DomainError with the same message the server would give
    const o = this.orgId;
    let id: string | number | null = null;
    switch (cmd.type) {
      case 'equipment.create':
        id = await this.rpc('mr_create_equipment', { p_org: o, p: cmd.input });
        if (cmd.input.specs && typeof id === 'string') await this.rpc('mr_set_equipment_specs', { p_org: o, p_id: id, p: cmd.input.specs });
        break;
      case 'equipment.update':
        id = await this.rpc('mr_update_equipment', { p_org: o, p_id: cmd.id, p: cmd.input });
        if (cmd.input.specs) await this.rpc('mr_set_equipment_specs', { p_org: o, p_id: cmd.id, p: cmd.input.specs });
        break;
      case 'equipment.inspect': id = await this.rpc('mr_record_inspection', { p_org: o, p_id: cmd.id, p_outcome: cmd.outcome, p_notes: cmd.notes, p_checklist: cmd.checklist ?? null }); break;
      case 'equipment.reopenInspection': id = await this.rpc('mr_reopen_inspection', { p_org: o, p_id: cmd.id, p_notes: cmd.notes }); break;
      case 'equipment.setAvailability': id = await this.rpc('mr_set_availability', { p_org: o, p_id: cmd.id, p_to: cmd.availability, p_reason: cmd.reason }); break;
      case 'request.create':
        id = await this.rpc('mr_create_request', { p_org: o, p: cmd.input.assisted ? { ...cmd.input, notes: `[Entered with staff assistance; consent confirmed] ${cmd.input.notes ?? ''}`.trim().slice(0, 300) } : cmd.input });
        if (cmd.input.needs && typeof id === 'string') await this.rpc('mr_set_request_needs', { p_org: o, p_id: id, p: cmd.input.needs });
        break;
      case 'request.update':
        id = await this.rpc('mr_update_request', { p_org: o, p_id: cmd.id, p: cmd.input });
        if (cmd.input.needs) await this.rpc('mr_set_request_needs', { p_org: o, p_id: cmd.id, p: cmd.input.needs });
        break;
      case 'request.verify': id = await this.rpc('mr_verify_request', { p_org: o, p_id: cmd.id }); break;
      case 'request.setUrgency': id = await this.rpc('mr_set_urgency', { p_org: o, p_id: cmd.id, p_urgency: cmd.urgency }); break;
      case 'request.cancel': id = await this.rpc('mr_set_request_status', { p_org: o, p_id: cmd.id, p_to: 'cancelled', p_reason: cmd.reason }); break;
      case 'request.close': id = await this.rpc('mr_set_request_status', { p_org: o, p_id: cmd.id, p_to: 'closed', p_reason: cmd.reason }); break;
      case 'request.reopen': id = await this.rpc('mr_set_request_status', { p_org: o, p_id: cmd.id, p_to: 'active', p_reason: '' }); break;
      case 'match.run': {
        // Road distances when a routing provider is configured; pairs it could not
        // route fall back to straight-line estimates and are labelled as such.
        const provider = configuredProvider();
        let routedCtx = ctx;
        if (provider) {
          const { items, requests } = engineInput(current, ctx.now);
          this.lastRouting = await prefetchRoutes(provider, sharedRouteCache, items, requests);
          routedCtx = { ...ctx, distance: cachedDistance(sharedRouteCache) };
        }
        const run = buildMatchRun(current, routedCtx, 'pending');
        id = await this.rpc('mr_record_match_run', {
          p_org: o,
          p: {
            mode: run.mode,
            fillReward: run.fillReward,
            ms: run.ms,
            proposals: run.proposals.map((p) => ({ equipmentId: p.equipmentId, requestId: p.requestId, miles: p.miles, cost: p.cost })),
            unmatchedRequestIds: run.unmatchedRequestIds,
            unusedEquipmentIds: run.unusedEquipmentIds,
            metrics: run.metrics,
            fcfsMetrics: run.fcfsMetrics,
          },
        });
        break;
      }
      case 'proposal.approve': id = await this.rpc('mr_approve_proposal', { p_org: o, p_proposal: cmd.proposalId }); break;
      case 'proposal.reject': id = await this.rpc('mr_reject_proposal', { p_org: o, p_proposal: cmd.proposalId, p_reason: cmd.reason }); break;
      case 'proposal.unreject': id = await this.rpc('mr_unreject_proposal', { p_org: o, p_proposal: cmd.proposalId }); break;
      case 'override.approve': id = await this.rpc('mr_approve_override', { p_org: o, p_equipment: cmd.equipmentId, p_request: cmd.requestId, p_reason: cmd.reason }); break;
      case 'handoff.reserve': id = await this.rpc('mr_reserve_handoff', { p_org: o, p_id: cmd.id, p_days: cmd.days, p_note: cmd.pickupNote }); break;
      case 'handoff.handOff': id = await this.rpc('mr_hand_off', { p_org: o, p_id: cmd.id }); break;
      case 'handoff.complete': id = await this.rpc('mr_complete_handoff', { p_org: o, p_id: cmd.id }); break;
      case 'handoff.cancel': id = await this.rpc('mr_cancel_handoff', { p_org: o, p_id: cmd.id, p_reason: cmd.reason }); break;
      case 'handoff.expireDue': await this.rpc('mr_expire_due', { p_org: o }); break;
    }
    const snapshot = await this.load();
    const serverId = typeof id === 'string' ? id : undefined;
    const message = serverId && dry.id && dry.id !== serverId ? dry.message.split(dry.id).join(serverId) : dry.message;
    return { snapshot, message, id: serverId ?? dry.id };
  }

  subscribe(onChange: () => void): () => void {
    // Light polling keeps multiple coordinators in sync without extra services.
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') onChange();
    }, 30_000);
    return () => clearInterval(t);
  }
}

export async function connectSupabaseStore(cfg: SupabaseConfig): Promise<{ store: SupabaseStore; user: WorkspaceUser; signOut: () => Promise<void> } | null> {
  const sb = getSupabaseClient(cfg);
  const { data } = await sb.auth.getSession();
  const session = data.session;
  if (!session) return null;
  const { data: mem, error } = await sb.from('memberships').select('org_id, role').eq('user_id', session.user.id);
  if (error) throw new Error(`Could not load your organization: ${error.message}`);
  let chosen: string | null = null;
  try {
    chosen = window.localStorage.getItem('mobilityrelay:active-org');
  } catch {
    /* ignore */
  }
  const m = mem?.find((x) => x.org_id === chosen) ?? mem?.[0];
  if (!m) throw new Error('Your account is not a coordinator of any organization. Register an organization or ask its administrator to add you.');
  const email = session.user.email ?? 'Coordinator';
  return {
    store: new SupabaseStore(sb, m.org_id, email, cfg.url),
    user: { email, role: m.role },
    signOut: async () => {
      await sb.auth.signOut();
      // Full page load on purpose: clears every in-memory Supabase session and cache after sign-out.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/');
    },
  };
}
