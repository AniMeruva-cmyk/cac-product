/**
 * Migration 0004: the database is the authority on safety. These tests call the
 * RPCs directly (as a malicious or buggy client could) and verify that no
 * pairing violating a hard requirement can be approved, through proposals OR
 * manual overrides, and that inspections cannot approve by default.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createDb, uid } from '../helpers/pg';

const COORD = uid(21);
let t: Awaited<ReturnType<typeof createDb>>;
let org: string;
const PASS = { frame: 'pass', wheels: 'pass', brakes: 'pass', folding: 'na', parts: 'pass', cleaned: 'pass', capacityLabel: 'pass' };

const as = <T>(fn: () => Promise<T>) => t.as(COORD, fn);
async function item(p: Record<string, unknown>, specs: Record<string, unknown> = {}, checklist: Record<string, unknown> | null = PASS) {
  const id = (await as(() => t.rpc('mr_create_equipment', [org, { description: 'Test item for safety', condition: 'Good', weightCapacity: 300, seatWidth: null, region: 'Charlotte', notes: '', ...p }]))) as string;
  if (Object.keys(specs).length) await as(() => t.rpc('mr_set_equipment_specs', [org, id, specs]));
  if (checklist) await as(() => t.rpc('mr_record_inspection', [org, id, 'approved', 'ok', checklist]));
  return id;
}
async function request(p: Record<string, unknown>, needs: Record<string, unknown> = {}) {
  const id = (await as(() => t.rpc('mr_create_request', [org, { pseudonym: 'A.B.', weightRequirement: 180, seatWidth: null, urgency: 2, region: 'Charlotte', notes: '', verified: true, ...p }]))) as string;
  if (Object.keys(needs).length) await as(() => t.rpc('mr_set_request_needs', [org, id, needs]));
  return id;
}
const override = (e: string, r: string) => as(() => t.rpc('mr_approve_override', [org, e, r, 'coordinator judgment']));

beforeAll(async () => {
  t = await createDb();
  await t.addUser(COORD, 'coord@s.test');
  org = (await as(() => t.rpc('mr_register_organization', [{ name: 'Safety Test Org' }]))) as string;
}, 120000);

describe('inspection checklist', () => {
  it('cannot approve without a complete, all-pass checklist', async () => {
    const id = await item({ type: 'Walker' }, {}, null);
    await expect(as(() => t.rpc('mr_record_inspection', [org, id, 'approved', '', null]))).rejects.toThrow(/checklist missing/);
    await expect(as(() => t.rpc('mr_record_inspection', [org, id, 'approved', '', { ...PASS, cleaned: undefined }]))).rejects.toThrow(/not answered/);
    await expect(as(() => t.rpc('mr_record_inspection', [org, id, 'approved', '', { ...PASS, frame: 'fail' }]))).rejects.toThrow(/failed/);
    await expect(as(() => t.rpc('mr_record_inspection', [org, id, 'approved', '', { ...PASS, parts: 'na' }]))).rejects.toThrow(/does-not-apply/);
    const st = await t.rows<{ inspection: string }>(`select inspection from public.equipment where org_id = $1 and id = $2`, [org, id]);
    expect(st[0]!.inspection).toBe('pending');
  });

  it('"needs more information" records the finding and keeps the item out of matching', async () => {
    const id = await item({ type: 'Walker' }, {}, null);
    await as(() => t.rpc('mr_record_inspection', [org, id, 'needs_info', 'Need the capacity label photo', { frame: 'pass' }]));
    const e = await t.rows<{ inspection: string }>(`select inspection from public.equipment where org_id = $1 and id = $2`, [org, id]);
    const i = await t.rows<{ outcome: string }>(`select outcome from public.inspections where org_id = $1 and equipment_id = $2`, [org, id]);
    expect(e[0]!.inspection).toBe('pending');
    expect(i.map((x) => x.outcome)).toEqual(['needs_info']);
  });

  it('a rollator cannot be approved through the old command (0007: the old command cannot approve anything)', async () => {
    const id = await item({ type: 'Rollator' }, {}, null);
    await expect(as(() => t.rpc('mr_inspect_equipment', [org, id, 'approved', '']))).rejects.toThrow(/checklist/);
  });

  it('a passing checklist records the brake check', async () => {
    const id = await item({ type: 'Rollator' });
    const e = await t.rows<{ brakes_checked: boolean; inspection: string }>(`select brakes_checked, inspection from public.equipment where org_id = $1 and id = $2`, [org, id]);
    expect(e[0]).toEqual({ brakes_checked: true, inspection: 'approved' });
  });
});

describe('hard constraints are enforced on approval (direct RPC calls)', () => {
  it('rollator with unknown brakes cannot be assigned even by override', async () => {
    const e = await item({ type: 'Rollator' }, {}, null);
    await t.db.query(`update public.equipment set inspection = 'approved' where org_id = $1 and id = $2`, [org, e]); // simulate legacy data
    const r = await request({ acceptedTypes: ['Rollator'] });
    await expect(override(e, r)).rejects.toThrow(/brakes/);
  });

  it('doorway width: too wide or unknown width fails', async () => {
    const wide = await item({ type: 'Walker' }, { overallWidth: 30 });
    const unknown = await item({ type: 'Walker' });
    const r = await request({ acceptedTypes: ['Walker'] }, { maxOverallWidth: 26 });
    await expect(override(wide, r)).rejects.toThrow(/too wide/);
    await expect(override(unknown, r)).rejects.toThrow(/overall width not recorded/);
  });

  it('seat depth, folding and handle height', async () => {
    const chair = await item({ type: 'Manual wheelchair', seatWidth: 18 }, { seatDepth: 14 });
    const r1 = await request({ acceptedTypes: ['Manual wheelchair'], seatWidth: 18 }, { seatDepth: 18 });
    await expect(override(chair, r1)).rejects.toThrow(/seat depth/);
    const walker = await item({ type: 'Walker' }, { foldable: false, handleHeightMin: 30, handleHeightMax: 34 });
    const r2 = await request({ acceptedTypes: ['Walker'] }, { needsFoldable: true });
    await expect(override(walker, r2)).rejects.toThrow(/folding/);
    const r3 = await request({ acceptedTypes: ['Walker'] }, { handleHeight: 37 });
    await expect(override(walker, r3)).rejects.toThrow(/handle height/);
  });

  it('delivery and travel limits (waived only when the item can be delivered)', async () => {
    const far = await item({ type: 'Walker', region: 'Gastonia' });
    const r1 = await request({ acceptedTypes: ['Walker'], region: 'Monroe' }, { maxTravelMiles: 10 });
    await expect(override(far, r1)).rejects.toThrow(/mi away/);
    const r2 = await request({ acceptedTypes: ['Walker'], region: 'Monroe' }, { needsDelivery: true });
    await expect(override(far, r2)).rejects.toThrow(/needs delivery/);
    const deliverable = await item({ type: 'Walker', region: 'Gastonia' }, { canDeliver: true });
    expect(await as(() => t.rpc('mr_check_pair', [org, deliverable, r1]))).toBeNull();
    expect(await override(deliverable, r1)).toMatch(/^HO-/);
  });

  it('a client-crafted invalid proposal cannot be approved', async () => {
    const wide = await item({ type: 'Walker' }, { overallWidth: 32 });
    const r = await request({ acceptedTypes: ['Walker'] }, { maxOverallWidth: 24 });
    await as(() => t.rpc('mr_record_match_run', [org, { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: wide, requestId: r, miles: 0, cost: {} }] }]));
    const p = await t.rows<{ id: string }>(`select id from public.proposed_matches where org_id = $1 and equipment_id = $2`, [org, wide]);
    await expect(as(() => t.rpc('mr_approve_proposal', [org, p[0]!.id]))).rejects.toThrow(/no longer qualifies.*too wide/);
  });

  it('editing requirements marks proposals stale, notifies coordinators, and blocks approval', async () => {
    const e = await item({ type: 'Walker' }, { overallWidth: 24 });
    const r = await request({ acceptedTypes: ['Walker'] });
    await as(() => t.rpc('mr_record_match_run', [org, { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: e, requestId: r, miles: 0, cost: {} }] }]));
    const p = await t.rows<{ id: string }>(`select id from public.proposed_matches where org_id = $1 and equipment_id = $2 and status = 'proposed'`, [org, e]);
    await as(() => t.rpc('mr_set_request_needs', [org, r, { maxOverallWidth: 22 }]));
    await expect(as(() => t.rpc('mr_approve_proposal', [org, p[0]!.id]))).rejects.toThrow(/stale/);
    const n = await as(() => t.rows<{ kind: string }>(`select kind from public.notifications`));
    expect(n.map((x) => x.kind)).toContain('match.stale');
  });

  it('mr_check_pair explains, and a valid pair is approved', async () => {
    const e = await item({ type: 'Walker' }, { overallWidth: 24, foldable: true, handleHeightMin: 30, handleHeightMax: 38 });
    const r = await request({ acceptedTypes: ['Walker'] }, { maxOverallWidth: 26, needsFoldable: true, handleHeight: 34 });
    expect(await as(() => t.rpc('mr_check_pair', [org, e, r]))).toBeNull();
    expect(await override(e, r)).toMatch(/^HO-/);
  });
});
