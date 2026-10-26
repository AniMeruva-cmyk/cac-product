import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStore, MemoryStorage, DEMO_STORAGE_KEY } from '@/lib/data/demo-store';
import { activeHandoffFor, DomainError } from '@/lib/domain/commands';
import { engineInput, isMatchableEquipment } from '@/lib/domain/engine-adapter';
import { buildDemoSnapshot } from '@/lib/domain/seed';
import { dashboardMetrics, runIsOutdated } from '@/lib/domain/selectors';
import type { Snapshot } from '@/lib/domain/types';
import { compareMethods, isCompatible } from '@/lib/engine';

const PASS_ALL = { frame: 'pass', wheels: 'pass', brakes: 'pass', folding: 'pass', parts: 'pass', cleaned: 'pass', capacityLabel: 'pass' } as const;

const T0 = new Date('2026-10-20T15:00:00Z');
let clock = T0;
const advance = (days: number) => (clock = new Date(clock.getTime() + days * 86400000));

let storage: MemoryStorage;
let store: DemoStore;
beforeEach(() => {
  clock = T0;
  storage = new MemoryStorage();
  store = new DemoStore(storage, () => clock);
});

const walker = { type: 'Walker' as const, description: 'Folding walker', condition: 'Good' as const, weightCapacity: 300, seatWidth: null, region: 'Charlotte', notes: '' };
const walkerReq = { pseudonym: 'Z.Q.', acceptedTypes: ['Walker' as const], weightRequirement: 180, seatWidth: null, urgency: 3 as const, region: 'Charlotte', notes: '', verified: true };

async function freshPair() {
  const a = await store.dispatch({ type: 'equipment.create', input: walker });
  const b = await store.dispatch({ type: 'request.create', input: walkerReq });
  return { eq: a.id!, rq: b.id! };
}

describe('demo seed', () => {
  it('meets the demo data requirements', () => {
    const s = buildDemoSnapshot(T0);
    expect(s.org.isDemo).toBe(true);
    expect(s.org.name).toMatch(/Demo Organization/);
    expect(s.equipment.length).toBeGreaterThanOrEqual(30);
    expect(s.equipment.length).toBeLessThanOrEqual(50);
    expect(s.requests.length).toBeGreaterThanOrEqual(40);
    expect(s.requests.length).toBeLessThanOrEqual(60);
    expect(new Set(s.equipment.map((e) => e.type)).size).toBeGreaterThanOrEqual(5);
    expect(s.equipment.some((e) => e.inspection === 'pending')).toBe(true);
    expect(s.handoffs.some((h) => h.status === 'completed')).toBe(true);
    expect(new Set(s.requests.map((r) => r.urgency)).size).toBe(3);
  });

  it('is deterministic for the same reset time', () => {
    expect(JSON.stringify(buildDemoSnapshot(T0))).toBe(JSON.stringify(buildDemoSnapshot(T0)));
  });

  it('contains a case where the optimizer fills more requests than first-come-first-served', () => {
    const s = buildDemoSnapshot(T0);
    const { items, requests, opts } = engineInput(s, T0);
    const c = compareMethods(items, requests, opts);
    expect(c.optMetrics.filled).toBeGreaterThan(c.fcfsMetrics.filled);
    expect(c.optMetrics.urgentFilled).toBeGreaterThan(c.fcfsMetrics.urgentFilled);
  });

  it('includes requests no current item can fill', () => {
    const s = buildDemoSnapshot(T0);
    const { items, requests } = engineInput(s, T0);
    const hard = requests.filter((r) => r.open && !items.some((i) => i.eligible && isCompatible(i, r)));
    expect(hard.length).toBeGreaterThanOrEqual(2);
  });
});

describe('equipment lifecycle', () => {
  it('new equipment starts pending and is never auto-approved or matched', async () => {
    const { eq } = await freshPair();
    const s = await store.load();
    const e = s.equipment.find((x) => x.id === eq)!;
    expect(e.inspection).toBe('pending');
    expect(isMatchableEquipment(e)).toBe(false);
    const run = await store.dispatch({ type: 'match.run' });
    const latest = run.snapshot.matchRuns.at(-1)!;
    expect(latest.proposals.some((p) => p.equipmentId === eq)).toBe(false);
  });

  it('approval makes equipment eligible; rejection requires a reason', async () => {
    const { eq } = await freshPair();
    await expect(store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'rejected', notes: '' })).rejects.toBeInstanceOf(DomainError);
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: 'ok' });
    const s = await store.load();
    expect(isMatchableEquipment(s.equipment.find((x) => x.id === eq)!)).toBe(true);
    expect(s.inspections.filter((i) => i.equipmentId === eq)).toHaveLength(1);
    await expect(store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' })).rejects.toThrow(/already approved/);
  });

  it('editing specifications of approved equipment requires re-inspection', async () => {
    const { eq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const r = await store.dispatch({ type: 'equipment.update', id: eq, input: { ...walker, weightCapacity: 400 } });
    expect(r.snapshot.equipment.find((x) => x.id === eq)!.inspection).toBe('pending');
  });

  it('validates input', async () => {
    await expect(store.dispatch({ type: 'equipment.create', input: { ...walker, weightCapacity: 20 } })).rejects.toThrow(/100 lb/);
    await expect(store.dispatch({ type: 'equipment.create', input: { ...walker, type: 'Manual wheelchair' } })).rejects.toThrow(/Seat width is required/);
    await expect(store.dispatch({ type: 'equipment.create', input: { ...walker, region: 'Nowhere' } })).rejects.toThrow(/region/);
  });

  it('withdrawn equipment cannot be matched or edited', async () => {
    const { eq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    await store.dispatch({ type: 'equipment.setAvailability', id: eq, availability: 'withdrawn', reason: 'donor' });
    const run = await store.dispatch({ type: 'match.run' });
    expect(run.snapshot.matchRuns.at(-1)!.proposals.some((p) => p.equipmentId === eq)).toBe(false);
    await expect(store.dispatch({ type: 'equipment.update', id: eq, input: walker })).rejects.toThrow(/withdrawn/);
    await expect(store.dispatch({ type: 'equipment.setAvailability', id: eq, availability: 'available', reason: '' })).rejects.toThrow(/withdrawn/);
  });
});

describe('requests', () => {
  it('rejects identifying or medical details', async () => {
    await expect(store.dispatch({ type: 'request.create', input: { ...walkerReq, pseudonym: 'John Smith' } })).rejects.toThrow(/full name/);
    await expect(store.dispatch({ type: 'request.create', input: { ...walkerReq, pseudonym: 'a@b.co' } })).rejects.toThrow(/emails/);
    await expect(store.dispatch({ type: 'request.create', input: { ...walkerReq, notes: 'recovering from stroke' } })).rejects.toThrow(/medical/);
  });

  it('unverified requests are not matched until verified', async () => {
    const { eq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const r2 = await store.dispatch({ type: 'request.create', input: { ...walkerReq, pseudonym: 'Y.Y.', verified: false } });
    let run = await store.dispatch({ type: 'match.run' });
    expect(run.snapshot.matchRuns.at(-1)!.proposals.some((p) => p.requestId === r2.id)).toBe(false);
    await store.dispatch({ type: 'request.verify', id: r2.id! });
    run = await store.dispatch({ type: 'match.run' });
    expect(run.snapshot.matchRuns.at(-1)!.unmatchedRequestIds.includes(r2.id!) || run.snapshot.matchRuns.at(-1)!.proposals.some((p) => p.requestId === r2.id)).toBe(true);
  });

  it('cancel requires a reason and can be undone with reopen', async () => {
    const { rq } = await freshPair();
    await expect(store.dispatch({ type: 'request.cancel', id: rq, reason: '' })).rejects.toBeInstanceOf(DomainError);
    await store.dispatch({ type: 'request.cancel', id: rq, reason: 'found elsewhere' });
    const r = await store.dispatch({ type: 'request.reopen', id: rq });
    expect(r.snapshot.requests.find((x) => x.id === rq)!.status).toBe('active');
  });
});

describe('end-to-end handoff workflow', () => {
  it('approve → reserve → hand off → complete, with audit trail and inventory updates', async () => {
    const { eq, rq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const run = await store.dispatch({ type: 'match.run' });
    const p = run.snapshot.matchRuns.at(-1)!.proposals.find((x) => x.requestId === rq);
    expect(p).toBeDefined();
    const ap = await store.dispatch({ type: 'proposal.approve', proposalId: p!.id });
    const hid = ap.id!;
    let s = ap.snapshot;
    expect(s.equipment.find((x) => x.id === p!.equipmentId)!.availability).toBe('reserved');
    expect(s.requests.find((x) => x.id === rq)!.status).toBe('reserved');

    // Held items are excluded from new runs.
    const run2 = await store.dispatch({ type: 'match.run' });
    expect(run2.snapshot.matchRuns.at(-1)!.proposals.some((x) => x.equipmentId === p!.equipmentId)).toBe(false);

    // Cannot skip states.
    await expect(store.dispatch({ type: 'handoff.complete', id: hid })).rejects.toThrow(/cannot move/);
    await expect(store.dispatch({ type: 'handoff.handOff', id: hid })).rejects.toThrow(/cannot move/);

    await store.dispatch({ type: 'handoff.reserve', id: hid, days: 3, pickupNote: 'Tue 2pm' });
    await store.dispatch({ type: 'handoff.handOff', id: hid });
    s = (await store.dispatch({ type: 'handoff.complete', id: hid })).snapshot;
    const h = s.handoffs.find((x) => x.id === hid)!;
    expect(h.status).toBe('completed');
    expect(h.history.map((x) => x.status)).toEqual(['proposed', 'approved', 'reserved', 'handed_off', 'completed']);
    expect(s.equipment.find((x) => x.id === p!.equipmentId)!.availability).toBe('handed_off');
    expect(s.requests.find((x) => x.id === rq)!.status).toBe('fulfilled');
    expect(s.audit.filter((a) => a.entityId === hid).map((a) => a.action)).toEqual(['handoff.approved', 'handoff.reserved', 'handoff.handed_off', 'handoff.completed']);
  });

  it('prevents double booking: one item cannot be in two active handoffs', async () => {
    const { eq } = await freshPair();
    await store.dispatch({ type: 'request.create', input: { ...walkerReq, pseudonym: 'Q.Q.' } });
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const s0 = await store.load();
    const rqIds = s0.requests.filter((r) => r.pseudonym === 'Z.Q.' || r.pseudonym === 'Q.Q.').map((r) => r.id);
    // Approve a manual override for the first, then try the same item for the second.
    await store.dispatch({ type: 'override.approve', equipmentId: eq, requestId: rqIds[0]!, reason: 'coordinator choice' });
    await expect(store.dispatch({ type: 'override.approve', equipmentId: eq, requestId: rqIds[1]!, reason: 'second try' })).rejects.toThrow();
    const s = await store.load();
    expect(s.handoffs.filter((h) => h.equipmentId === eq && ['approved', 'reserved', 'handed_off'].includes(h.status))).toHaveLength(1);
  });

  it('stale proposals cannot be approved after data changes', async () => {
    const { eq, rq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const run = await store.dispatch({ type: 'match.run' });
    const p = run.snapshot.matchRuns.at(-1)!.proposals.find((x) => x.requestId === rq)!;
    await store.dispatch({ type: 'equipment.setAvailability', id: p.equipmentId, availability: 'unavailable', reason: 'repair' });
    await expect(store.dispatch({ type: 'proposal.approve', proposalId: p.id })).rejects.toThrow(/stale|Rerun/);
  });

  it('a proposal from an older run cannot be approved', async () => {
    const { eq, rq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const run1 = await store.dispatch({ type: 'match.run' });
    const p = run1.snapshot.matchRuns.at(-1)!.proposals.find((x) => x.requestId === rq)!;
    await store.dispatch({ type: 'match.run' });
    await expect(store.dispatch({ type: 'proposal.approve', proposalId: p.id })).rejects.toThrow();
  });

  it('rejecting a proposal excludes that pairing from future runs, and can be undone', async () => {
    const { eq, rq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const run = await store.dispatch({ type: 'match.run' });
    const p = run.snapshot.matchRuns.at(-1)!.proposals.find((x) => x.requestId === rq)!;
    await store.dispatch({ type: 'proposal.reject', proposalId: p.id, reason: 'recipient prefers rollator' });
    const run2 = await store.dispatch({ type: 'match.run' });
    expect(run2.snapshot.matchRuns.at(-1)!.proposals.some((x) => x.equipmentId === p.equipmentId && x.requestId === p.requestId)).toBe(false);
    await store.dispatch({ type: 'proposal.unreject', proposalId: p.id });
    expect((await store.load()).vetoes).toHaveLength(0);
  });

  it('cancelling releases the item and request for matching', async () => {
    const { eq, rq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const ap = await store.dispatch({ type: 'override.approve', equipmentId: eq, requestId: rq, reason: 'test' });
    await store.dispatch({ type: 'handoff.reserve', id: ap.id!, days: 2, pickupNote: '' });
    const s = (await store.dispatch({ type: 'handoff.cancel', id: ap.id!, reason: 'no show' })).snapshot;
    expect(s.equipment.find((x) => x.id === eq)!.availability).toBe('available');
    expect(s.requests.find((x) => x.id === rq)!.status).toBe('active');
    expect(activeHandoffFor(s, { equipmentId: eq })).toBeUndefined();
  });

  it('reservations expire after their window and release the hold', async () => {
    const { eq, rq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const ap = await store.dispatch({ type: 'override.approve', equipmentId: eq, requestId: rq, reason: 'test' });
    await store.dispatch({ type: 'handoff.reserve', id: ap.id!, days: 2, pickupNote: '' });
    advance(3);
    await expect(store.dispatch({ type: 'handoff.handOff', id: ap.id! })).rejects.toThrow(/expired/);
    const s = await store.load();
    expect(s.handoffs.find((h) => h.id === ap.id)!.status).toBe('expired');
    expect(s.equipment.find((x) => x.id === eq)!.availability).toBe('available');
  });

  it('cannot cancel a handoff that already happened', async () => {
    const { eq, rq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const ap = await store.dispatch({ type: 'override.approve', equipmentId: eq, requestId: rq, reason: 'test' });
    await store.dispatch({ type: 'handoff.reserve', id: ap.id!, days: 2, pickupNote: '' });
    await store.dispatch({ type: 'handoff.handOff', id: ap.id! });
    await expect(store.dispatch({ type: 'handoff.cancel', id: ap.id!, reason: 'oops' })).rejects.toThrow(/cannot move/);
  });

  it('overrides that break a hard constraint are refused', async () => {
    const { eq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const heavy = await store.dispatch({ type: 'request.create', input: { ...walkerReq, pseudonym: 'H.H.', weightRequirement: 450 } });
    await expect(store.dispatch({ type: 'override.approve', equipmentId: eq, requestId: heavy.id!, reason: 'try' })).rejects.toThrow(/no longer qualifies|Supports/);
  });
});

describe('persistence and reset', () => {
  it('persists across store instances (simulated page refresh)', async () => {
    const { eq } = await freshPair();
    const again = new DemoStore(storage, () => clock);
    const s = await again.load();
    expect(s.equipment.some((x) => x.id === eq)).toBe(true);
  });

  it('a second tab working from the same storage sees the first tab’s reservation', async () => {
    const { eq, rq } = await freshPair();
    await store.dispatch({ type: 'equipment.inspect', id: eq, outcome: 'approved', notes: '' });
    const tab2 = new DemoStore(storage, () => clock);
    await store.dispatch({ type: 'override.approve', equipmentId: eq, requestId: rq, reason: 'tab 1' });
    const other = await tab2.dispatch({ type: 'request.create', input: { ...walkerReq, pseudonym: 'T.T.' } });
    await expect(tab2.dispatch({ type: 'override.approve', equipmentId: eq, requestId: other.id!, reason: 'tab 2' })).rejects.toThrow();
  });

  it('reset restores the original dataset', async () => {
    const before = await store.load();
    await freshPair();
    await store.reset();
    const after = await store.load();
    expect(after.equipment.length).toBe(before.equipment.length);
    expect(after.matchRuns).toHaveLength(0);
  });

  it('recovers from corrupted storage by reseeding', async () => {
    storage.setItem(DEMO_STORAGE_KEY, '{not json');
    const s = await store.load();
    expect(s.org.isDemo).toBe(true);
  });
});

describe('dashboard', () => {
  it('computes metrics from the live snapshot', async () => {
    const s: Snapshot = await store.load();
    const m = dashboardMetrics(s, clock);
    expect(m.pendingInspection).toBe(s.equipment.filter((e) => e.inspection === 'pending').length);
    expect(m.completedHandoffs).toBe(s.handoffs.filter((h) => h.status === 'completed').length);
    const after = await store.dispatch({ type: 'equipment.inspect', id: s.equipment.find((e) => e.inspection === 'pending')!.id, outcome: 'approved', notes: '', checklist: PASS_ALL });
    expect(dashboardMetrics(after.snapshot, clock).pendingInspection).toBe(m.pendingInspection - 1);
  });

  it('flags a run as outdated after data changes', async () => {
    await store.dispatch({ type: 'match.run' });
    advance(0.001);
    let s = await store.load();
    expect(runIsOutdated(s)).toBe(false);
    const pend = s.equipment.find((e) => e.inspection === 'pending')!;
    s = (await store.dispatch({ type: 'equipment.inspect', id: pend.id, outcome: 'approved', notes: '', checklist: PASS_ALL })).snapshot;
    expect(runIsOutdated(s)).toBe(true);
  });
});

describe('inspection checklist (demo store mirrors the database rules)', () => {
  it('rollators need a passing brake check; failing checks block approval; needs-info keeps the item pending', async () => {
    const store = new DemoStore(new MemoryStorage());
    const s = await store.load();
    const roll = (await store.dispatch({ type: 'equipment.create', input: { type: 'Rollator', description: 'Rollator for test', condition: 'Good', weightCapacity: 300, seatWidth: null, region: 'Charlotte', location: null, notes: '' } })).id!;
    await expect(store.dispatch({ type: 'equipment.inspect', id: roll, outcome: 'approved', notes: '' })).rejects.toThrow(/brake check/);
    await expect(store.dispatch({ type: 'equipment.inspect', id: roll, outcome: 'approved', notes: '', checklist: { ...PASS_ALL, brakes: 'fail' } })).rejects.toThrow(/cannot be approved/);
    await expect(store.dispatch({ type: 'equipment.inspect', id: roll, outcome: 'approved', notes: '', checklist: { frame: 'pass' } })).rejects.toThrow(/Answer every/);
    const ni = await store.dispatch({ type: 'equipment.inspect', id: roll, outcome: 'needs_info', notes: 'Missing a handgrip' });
    expect(ni.snapshot.equipment.find((e) => e.id === roll)!.inspection).toBe('pending');
    const ok = await store.dispatch({ type: 'equipment.inspect', id: roll, outcome: 'approved', notes: '', checklist: { ...PASS_ALL, folding: 'na' } });
    const e = ok.snapshot.equipment.find((x) => x.id === roll)!;
    expect(e.inspection).toBe('approved');
    expect(e.specs?.brakesChecked).toBe(true);
    expect(s).toBeTruthy();
  });
});

describe('assisted request (entered by staff with consent)', () => {
  it('records that the request was entered with assistance, in the request and the audit trail', async () => {
    const store = new DemoStore(new MemoryStorage());
    await store.load();
    const r = await store.dispatch({ type: 'request.create', input: { pseudonym: 'E.R.', acceptedTypes: ['Walker'], weightRequirement: 160, seatWidth: null, urgency: 2, region: 'Concord', notes: 'Prefers morning calls', verified: false, assisted: true } });
    const req = r.snapshot.requests.find((x) => x.id === r.id)!;
    expect(req.notes).toMatch(/^\[Entered with staff assistance; consent confirmed\] Prefers morning calls/);
    expect(r.snapshot.audit.at(-1)!.summary).toMatch(/entered by staff with the person’s consent/);
  });
});
