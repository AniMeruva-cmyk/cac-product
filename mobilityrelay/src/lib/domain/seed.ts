import { generateScenario, rng } from '@/lib/engine/simulate';
import { REGIONS } from '@/lib/engine/geo';
import { isSeated, type EquipmentType, type Urgency } from '@/lib/engine/types';
import { DAY_MS } from './engine-adapter';
import type { AuditEvent, Condition, Equipment, Handoff, Inspection, RecipientRequest, Snapshot } from './types';

/**
 * Seed data for the fictional demo organization.
 *
 * EVERYTHING HERE IS SYNTHETIC. "Charlotte Mobility Exchange" is not a real
 * organization; the people are initials generated at random; the equipment
 * does not exist. Data is generated deterministically from a fixed seed, with
 * dates relative to the moment the demo is (re)set, so a reset always
 * produces the same queue.
 */
export const DEMO_ORG = { id: 'org-demo-cme', name: 'Charlotte Mobility Exchange — Demo Organization', isDemo: true } as const;
/** Chosen (scripts/sweep-seed.ts) so the demo queue shows a clear difference between methods. */
export const DEMO_SEED = 1590;
const GEN_ITEMS = 43;
const GEN_REQUESTS = 42;
export const DEMO_ACTOR = 'Demo coordinator';

const DESCRIPTIONS: Record<EquipmentType, string[]> = {
  'Manual wheelchair': ['Folding manual wheelchair, swing-away footrests', 'Lightweight manual wheelchair, desk-length arms', 'Standard manual wheelchair, removable armrests'],
  'Transport chair': ['Transport chair with hand brakes', 'Compact folding transport chair'],
  Rollator: ['Four-wheel rollator with seat and basket', 'Rollator with padded seat, loop brakes'],
  Walker: ['Folding two-button walker with front wheels', 'Standard folding walker, adjustable height'],
  'Knee scooter': ['Steerable knee scooter with basket', 'Folding knee scooter, dual brakes'],
  'Shower chair': ['Shower chair with back, adjustable legs', 'Tub transfer bench'],
};

/** A timestamp `daysAgo` whole days before `now`, offset by a few minutes (always < 1 day, so waiting-day counts are exact). */
const iso = (now: Date, daysAgo: number, slot = 10) => new Date(now.getTime() - daysAgo * DAY_MS - slot * 3 * 60_000).toISOString();

export function buildDemoSnapshot(now: Date = new Date()): Snapshot {
  const r = rng(DEMO_SEED + 7);
  const gen = generateScenario(DEMO_SEED, { items: GEN_ITEMS, requests: GEN_REQUESTS });
  const equipment: Equipment[] = [];
  const requests: RecipientRequest[] = [];
  const inspections: Inspection[] = [];
  const handoffs: Handoff[] = [];
  const audit: AuditEvent[] = [];
  let ev = 0;
  let ins = 0;
  const log = (at: string, actor: string, entity: AuditEvent['entity'], entityId: string, action: string, summary: string) =>
    audit.push({ id: `EV-${++ev}`, at, actor, entity, entityId, action, summary });

  // --- A hand-built cluster where first-come-first-served visibly loses a match ---
  // Same structure as the landing-page example in the original prototype.
  const crafted: Array<Omit<Equipment, 'id' | 'createdAt' | 'updatedAt' | 'inspection' | 'availability' | 'receivedAt' | 'notes' | 'location' | 'description'>> = [
    { type: 'Manual wheelchair', seatWidth: 18, weightCapacity: 300, region: 'Matthews', condition: 'Good' },
    { type: 'Transport chair', seatWidth: 18, weightCapacity: 300, region: 'Huntersville', condition: 'Like new' },
    { type: 'Rollator', seatWidth: null, weightCapacity: 350, region: 'Monroe', condition: 'Good' },
    { type: 'Walker', seatWidth: null, weightCapacity: 300, region: 'Concord', condition: 'Good' },
    { type: 'Manual wheelchair', seatWidth: 20, weightCapacity: 350, region: 'Gastonia', condition: 'Fair' },
  ];
  type Spec = { type: EquipmentType; seatWidth: number | null; weightCapacity: number; region: string; condition: Condition };
  const specs: Spec[] = [...crafted, ...gen.items.map((g) => ({ type: g.type, seatWidth: g.seatWidth, weightCapacity: g.weightLimit, region: g.region, condition: g.condition as Condition }))];

  specs.forEach((sp, i) => {
    const id = `EQ-${1001 + i}`;
    const receivedDays = 3 + Math.floor(r() * 70);
    const jitter = r() < 0.5;
    const c = REGIONS[sp.region]!;
    const descs = DESCRIPTIONS[sp.type];
    const description = (isSeated(sp.type) ? `${sp.seatWidth}" ` : '') + descs[Math.floor(r() * descs.length)]!;
    const e: Equipment = {
      id,
      type: sp.type,
      description,
      condition: sp.condition,
      weightCapacity: sp.weightCapacity,
      seatWidth: sp.seatWidth,
      region: sp.region,
      location: jitter ? { lat: +(c.lat + (r() - 0.5) * 0.06).toFixed(4), lng: +(c.lng + (r() - 0.5) * 0.07).toFixed(4) } : null,
      inspection: 'approved',
      availability: 'available',
      receivedAt: iso(now, receivedDays, 14),
      notes: '',
      createdAt: iso(now, receivedDays, 14),
      updatedAt: iso(now, receivedDays, 14),
    };
    // Lifecycle mix for generated items (indices after the crafted five).
    const k = i - crafted.length;
    if (k >= 0 && k < 6) {
      e.inspection = 'pending';
      e.receivedAt = e.createdAt = e.updatedAt = iso(now, 1 + (k % 3), 15);
      e.notes = k === 0 ? 'Donor drop-off; needs cleaning and brake check' : '';
    } else if (k === 6 || k === 7) {
      e.inspection = 'rejected';
      e.notes = k === 6 ? 'Cracked frame' : 'Missing brake assembly';
    } else if (k === 8) {
      e.availability = 'withdrawn';
      e.notes = 'Donor asked for it back';
    } else if (k === 9) {
      e.availability = 'unavailable';
      e.notes = 'Out for repair: new tires';
    }
    // Approved rollators record the brake check from their (synthetic) inspection.
    if (e.type === 'Rollator' && e.inspection === 'approved') e.specs = { brakesChecked: true };
    equipment.push(e);
    log(e.receivedAt, 'Intake', 'equipment', id, 'equipment.created', `Received ${id} (${e.type})`);
    if (e.inspection !== 'pending') {
      const at = iso(now, Math.max(0, receivedDays - 1), 16);
      inspections.push({ id: `IN-${++ins}`, equipmentId: id, at, actor: 'Staff inspector', outcome: e.inspection === 'rejected' ? 'rejected' : 'approved', notes: e.inspection === 'rejected' ? e.notes : 'Cleaned, brakes and frame checked' });
      log(at, 'Staff inspector', 'equipment', id, `equipment.${e.inspection}`, e.inspection === 'rejected' ? `Rejected ${id}: ${e.notes}` : `Approved ${id} after inspection`);
    }
  });

  const craftedReqs: Array<{ pseudonym: string; acceptedTypes: EquipmentType[]; seatWidth: number | null; weightRequirement: number; urgency: Urgency; waiting: number; region: string; notes: string }> = [
    { pseudonym: 'D.P.', acceptedTypes: ['Manual wheelchair', 'Transport chair'], seatWidth: 18, weightRequirement: 180, urgency: 1, waiting: 41, region: 'Mint Hill', notes: 'Any chair, 18"' },
    { pseudonym: 'L.W.', acceptedTypes: ['Manual wheelchair'], seatWidth: 17, weightRequirement: 210, urgency: 3, waiting: 16, region: 'Indian Trail', notes: 'Self-propelling; hospital discharge this week' },
    { pseudonym: 'M.K.', acceptedTypes: ['Walker', 'Rollator'], seatWidth: null, weightRequirement: 200, urgency: 1, waiting: 40, region: 'Monroe', notes: '' },
    { pseudonym: 'G.T.', acceptedTypes: ['Rollator', 'Walker'], seatWidth: null, weightRequirement: 320, urgency: 2, waiting: 11, region: 'Charlotte', notes: 'Needs 320 lb rating' },
    { pseudonym: 'S.A.', acceptedTypes: ['Manual wheelchair', 'Transport chair'], seatWidth: 20, weightRequirement: 260, urgency: 2, waiting: 9, region: 'Kannapolis', notes: '' },
    { pseudonym: 'B.N.', acceptedTypes: ['Transport chair', 'Manual wheelchair'], seatWidth: 18, weightRequirement: 150, urgency: 1, waiting: 3, region: 'Waxhaw', notes: '' },
  ];
  type RSpec = (typeof craftedReqs)[number];
  const rspecs: RSpec[] = [
    ...craftedReqs,
    ...gen.requests.map((g) => ({ pseudonym: g.who, acceptedTypes: g.accepts, seatWidth: g.seatWidth, weightRequirement: g.weight, urgency: g.urgency, waiting: g.waitingDays, region: g.region, notes: '' })),
  ];
  // Two deliberately hard-to-fill requests.
  rspecs.push({ pseudonym: 'H.R.', acceptedTypes: ['Manual wheelchair'], seatWidth: 26, weightRequirement: 400, urgency: 2, waiting: 22, region: 'Concord', notes: 'Bariatric chair needed; no current inventory fits' });
  rspecs.push({ pseudonym: 'P.C.', acceptedTypes: ['Shower chair'], seatWidth: null, weightRequirement: 520, urgency: 1, waiting: 8, region: 'Gastonia', notes: 'Heavy-duty bench' });

  rspecs.forEach((sp, i) => {
    const id = `RQ-${2001 + i}`;
    const submittedAt = iso(now, sp.waiting, 9 + (i % 8));
    const rq: RecipientRequest = {
      id,
      pseudonym: sp.pseudonym,
      acceptedTypes: sp.acceptedTypes,
      weightRequirement: sp.weightRequirement,
      seatWidth: sp.acceptedTypes.some(isSeated) ? sp.seatWidth : null,
      urgency: sp.urgency,
      submittedAt,
      region: sp.region,
      status: 'active',
      verification: 'verified',
      notes: sp.notes,
      createdAt: submittedAt,
      updatedAt: submittedAt,
    };
    const k = i - craftedReqs.length;
    if (k === 0 || k === 1 || k === 2) {
      rq.verification = 'unverified';
      rq.submittedAt = rq.createdAt = rq.updatedAt = iso(now, k, 11);
    } else if (k === 3) {
      rq.status = 'cancelled';
      rq.notes = 'Recipient found equipment through family';
    } else if (k === 4) {
      rq.status = 'closed';
      rq.notes = 'No response after three contact attempts';
    }
    requests.push(rq);
    log(rq.createdAt, 'Intake', 'request', id, 'request.created', `Created ${id}`);
    if (rq.verification === 'verified') log(rq.createdAt, 'Intake', 'request', id, 'request.verified', `Verified ${id}`);
    if (rq.status === 'cancelled' || rq.status === 'closed') log(iso(now, 1), DEMO_ACTOR, 'request', id, `request.${rq.status}`, `${id} ${rq.status}: ${rq.notes}`);
  });

  // --- Historical handoffs: four completed, one reserved and in progress ---
  const pairs: Array<{ eq: number; rq: number; status: 'completed' | 'reserved'; daysAgo: number }> = [];
  const usableEq = equipment.map((e, i) => ({ e, i })).filter(({ e, i }) => i >= crafted.length + 10 && e.inspection === 'approved' && e.availability === 'available');
  const usedReq = new Set<number>();
  for (const { e, i } of usableEq) {
    if (pairs.length >= 5) break;
    const j = requests.findIndex(
      (q, idx) =>
        idx >= craftedReqs.length + 5 &&
        !usedReq.has(idx) &&
        q.status === 'active' &&
        q.verification === 'verified' &&
        q.acceptedTypes.includes(e.type) &&
        e.weightCapacity >= q.weightRequirement &&
        (!isSeated(e.type) || (q.seatWidth != null && e.seatWidth != null && Math.abs(q.seatWidth - e.seatWidth) <= 1)),
    );
    if (j < 0) continue;
    usedReq.add(j);
    pairs.push({ eq: i, rq: j, status: pairs.length < 4 ? 'completed' : 'reserved', daysAgo: pairs.length < 4 ? 20 - pairs.length * 4 : 1 });
  }
  pairs.forEach((p, n) => {
    const e = equipment[p.eq]!;
    const q = requests[p.rq]!;
    const id = `HO-${3001 + n}`;
    const t0 = p.daysAgo;
    const history: Handoff['history'] = [
      { status: 'proposed', at: iso(now, t0, 9), actor: 'Matching engine', note: 'Proposed in an earlier matching run' },
      { status: 'approved', at: iso(now, t0, 10), actor: DEMO_ACTOR, note: 'Approved from optimizer proposal' },
      { status: 'reserved', at: iso(now, t0, 11), actor: DEMO_ACTOR, note: 'Pickup scheduled' },
    ];
    if (p.status === 'completed') {
      history.push({ status: 'handed_off', at: iso(now, t0 - 2, 13), actor: DEMO_ACTOR, note: 'Equipment handed to recipient' });
      history.push({ status: 'completed', at: iso(now, t0 - 3, 15), actor: DEMO_ACTOR, note: 'Follow-up confirmed' });
      e.availability = 'handed_off';
      q.status = 'fulfilled';
    } else {
      e.availability = 'reserved';
      q.status = 'reserved';
    }
    const h: Handoff = {
      id,
      proposalId: null,
      runId: null,
      equipmentId: e.id,
      requestId: q.id,
      status: p.status,
      miles: 0,
      manualOverride: false,
      createdAt: iso(now, t0, 10),
      reservedUntil: p.status === 'reserved' ? new Date(now.getTime() + 4 * DAY_MS).toISOString() : null,
      pickupNote: p.status === 'reserved' ? 'Pickup Thursday at the warehouse' : 'Picked up at warehouse',
      history,
    };
    const ep = e.location ?? REGIONS[e.region]!;
    const rp = REGIONS[q.region]!;
    const rad = Math.PI / 180;
    const hh = Math.sin(((rp.lat - ep.lat) * rad) / 2) ** 2 + Math.cos(ep.lat * rad) * Math.cos(rp.lat * rad) * Math.sin(((rp.lng - ep.lng) * rad) / 2) ** 2;
    h.miles = 2 * 3958.8 * Math.asin(Math.sqrt(hh));
    handoffs.push(h);
    for (const step of history.slice(1)) log(step.at, step.actor, 'handoff', id, `handoff.${step.status}`, `${id} ${step.status.replace('_', ' ')} (${e.id} → ${q.id})`);
  });

  audit.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  audit.forEach((a, i) => (a.id = `EV-${i + 1}`));
  audit.push({ id: `EV-${audit.length + 1}`, at: now.toISOString(), actor: 'System', entity: 'system', entityId: DEMO_ORG.id, action: 'demo.seeded', summary: 'Demo data loaded (synthetic)' });

  return {
    schemaVersion: 1,
    org: { ...DEMO_ORG },
    equipment,
    inspections,
    requests,
    matchRuns: [],
    handoffs,
    vetoes: [],
    audit,
    counters: { EQ: 1000 + equipment.length, RQ: 2000 + requests.length, HO: 3000 + handoffs.length, EV: audit.length, IN: ins, RUN: 0 },
    seededAt: now.toISOString(),
  };
}
