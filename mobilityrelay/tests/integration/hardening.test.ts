/**
 * Migrations 0005–0008, tested by calling the database directly as different
 * users (as a malicious or buggy client could): private photo access, the
 * shared rate limiter, the closed checklist bypass, trigger-based stale
 * detection, reviewer attribution and pilot metrics.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createDb, uid } from '../helpers/pg';

const COORD = uid(31);
const DONOR = uid(32);
const OTHER = uid(33);
const STRANGER_COORD = uid(34);
const PASS_WALKER = { frame: 'pass', wheels: 'na', brakes: 'pass', folding: 'na', parts: 'pass', cleaned: 'pass', capacityLabel: 'pass' };
const SECRET = 'test-secret-0123456789-abcdefghij';

let t: Awaited<ReturnType<typeof createDb>>;
let org: string;
let otherOrg: string;

const as = <T>(u: string | null, fn: () => Promise<T>) => t.as(u, fn);
async function walker(extra: Record<string, unknown> = {}) {
  return (await as(COORD, () => t.rpc('mr_create_equipment', [org, { type: 'Walker', description: 'Folding walker', condition: 'Good', weightCapacity: 300, seatWidth: null, region: 'Charlotte', notes: '', ...extra }]))) as string;
}
const approve = (id: string) => as(COORD, () => t.rpc('mr_record_inspection', [org, id, 'approved', 'ok', PASS_WALKER]));
async function request() {
  return (await as(COORD, () => t.rpc('mr_create_request', [org, { pseudonym: 'Q.R.', acceptedTypes: ['Walker'], weightRequirement: 180, seatWidth: null, urgency: 2, region: 'Charlotte', notes: '', verified: true }]))) as string;
}
async function proposal(e: string, r: string) {
  await as(COORD, () => t.rpc('mr_record_match_run', [org, { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: e, requestId: r, miles: 0, cost: {} }] }]));
  const p = await t.rows<{ id: string }>(`select id from public.proposed_matches where org_id = $1 and equipment_id = $2 and request_id = $3 order by id desc limit 1`, [org, e, r]);
  return p[0]!.id;
}
const status = async (pid: string) => (await t.rows<{ status: string }>(`select status from public.proposed_matches where org_id = $1 and id = $2`, [org, pid]))[0]!.status;

beforeAll(async () => {
  t = await createDb();
  for (const [u, e] of [[COORD, 'c@h.test'], [DONOR, 'd@h.test'], [OTHER, 'o@h.test'], [STRANGER_COORD, 's@h.test']] as const) await t.addUser(u, e);
  org = (await as(COORD, () => t.rpc('mr_register_organization', [{ name: 'Hardening Org' }]))) as string;
  otherOrg = (await as(STRANGER_COORD, () => t.rpc('mr_register_organization', [{ name: 'Other Org' }]))) as string;
  expect(otherOrg).toBeTruthy();
}, 120000);

describe('0005 private photos', () => {
  let item: string;
  const path = `${DONOR}/photo-1.jpg`;
  const readable = (u: string | null) => as(u, () => t.rpc('mr_photo_readable', [path]));

  beforeAll(async () => {
    item = await walker();
    await t.db.query(`insert into public.equipment_photos (org_id, equipment_id, path, uploaded_by) values ($1, $2, $3, $4)`, [org, item, path, DONOR]);
  });

  it('a pending item’s photo is private: anon and other users cannot read it', async () => {
    expect(await readable(null)).toBe(false);
    expect(await readable(OTHER)).toBe(false);
    expect(await readable(STRANGER_COORD)).toBe(false);
  });

  it('the uploader and the receiving organization can read it', async () => {
    expect(await readable(DONOR)).toBe(true);
    expect(await readable(COORD)).toBe(true);
  });

  it('approved + available is still private until the organization is verified', async () => {
    await approve(item);
    expect(await readable(null)).toBe(false);
    await t.db.query(`update public.organizations set verification_status = 'verified' where id = $1`, [org]);
    expect(await readable(null)).toBe(true);
    expect(await readable(OTHER)).toBe(true);
  });

  it('withdrawing the item makes the photo private again', async () => {
    await as(COORD, () => t.rpc('mr_set_availability', [org, item, 'withdrawn', 'donor took it back']));
    expect(await readable(null)).toBe(false);
    expect(await readable(DONOR)).toBe(true);
  });
});

describe('0006 shared rate limiter', () => {
  it('refuses callers without the server secret, even before one is configured', async () => {
    await expect(as(null, () => t.rpc('mr_rate_hit', ['guess', 'ai:1.2.3.4', 60, 5]))).rejects.toThrow(/not authorized/);
    await t.db.query(`insert into public.rate_limit_config (id, secret) values (1, $1)`, [SECRET]);
    await expect(as(OTHER, () => t.rpc('mr_rate_hit', ['wrong-secret', 'ai:1.2.3.4', 60, 5]))).rejects.toThrow(/not authorized/);
  });

  it('counts hits in a shared window and reports remaining allowance', async () => {
    const hit = () => as(null, () => t.rpc('mr_rate_hit', [SECRET, 'ai:9.9.9.9', 60, 3]));
    expect([await hit(), await hit(), await hit(), await hit()]).toEqual([2, 1, 0, -1]);
    expect(await as(null, () => t.rpc('mr_rate_hit', [SECRET, 'ai:8.8.8.8', 60, 3]))).toBe(2);
  });

  it('clients cannot read the secret or the counters', async () => {
    await expect(as(OTHER, () => t.rows(`select * from public.rate_limit_config`))).rejects.toThrow(/permission denied/);
    await expect(as(null, () => t.rows(`select * from public.rate_limit_hits`))).rejects.toThrow(/permission denied/);
  });
});

describe('0007 safety hardening', () => {
  it('the legacy inspection command can no longer approve without the checklist', async () => {
    const id = await walker();
    await expect(as(COORD, () => t.rpc('mr_inspect_equipment', [org, id, 'approved', 'looks fine']))).rejects.toThrow(/checklist/);
    expect(await as(COORD, () => t.rpc('mr_inspect_equipment', [org, id, 'rejected', 'cracked frame']))).toBe(id);
  });

  it('any change to a matching-relevant field marks open proposals stale, whatever code path made it', async () => {
    const e = await walker();
    await approve(e);
    const r = await request();
    const p = await proposal(e, r);
    await t.db.query(`update public.equipment set overall_width = 30 where org_id = $1 and id = $2`, [org, e]); // not via an RPC
    expect(await status(p)).toBe('stale');
  });

  it('editing a note does not invalidate a review', async () => {
    const e = await walker();
    await approve(e);
    const r = await request();
    const p = await proposal(e, r);
    await t.db.query(`update public.equipment set notes = 'stored in bay 3' where org_id = $1 and id = $2`, [org, e]);
    await t.db.query(`update public.requests set notes = 'prefers mornings' where org_id = $1 and id = $2`, [org, r]);
    expect(await status(p)).toBe('proposed');
  });

  it('approving a proposal records the reviewer and does not raise a false stale alert', async () => {
    const e = await walker();
    await approve(e);
    const r = await request();
    const p = await proposal(e, r);
    await t.db.query(`delete from public.notifications`);
    await as(COORD, () => t.rpc('mr_approve_proposal', [org, p]));
    const row = (await t.rows<{ status: string; decided_by_id: string }>(`select status, decided_by_id from public.proposed_matches where org_id = $1 and id = $2`, [org, p]))[0]!;
    expect(row).toEqual({ status: 'approved', decided_by_id: COORD });
    const n = await t.rows<{ kind: string }>(`select kind from public.notifications where kind = 'match.stale'`);
    expect(n).toHaveLength(0);
  });
});

describe('double booking', () => {
  it('one item cannot be reserved for two requests, and one request cannot hold two items', async () => {
    const e = await walker();
    await approve(e);
    const r1 = await request();
    const r2 = await request();
    expect(await as(COORD, () => t.rpc('mr_approve_override', [org, e, r1, 'coordinator judgment']))).toMatch(/^HO-/);
    await expect(as(COORD, () => t.rpc('mr_approve_override', [org, e, r2, 'coordinator judgment']))).rejects.toThrow();
    const e2 = await walker();
    await approve(e2);
    await expect(as(COORD, () => t.rpc('mr_approve_override', [org, e2, r1, 'coordinator judgment']))).rejects.toThrow();
    const active = await t.rows<{ n: number }>(`select count(*)::int as n from public.handoffs where org_id = $1 and equipment_id = $2 and status in ('approved','reserved','handed_off')`, [org, e]);
    expect(active[0]!.n).toBe(1);
  });
});

describe('0008 pilot metrics', () => {
  it('reports counts from recorded rows only, to members only', async () => {
    const m = (await as(COORD, () => t.rpc('mr_pilot_metrics', [org, null]))) as Record<string, unknown>;
    expect(m.donations_received).toBeGreaterThan(0);
    expect(m.matches_approved).toBeGreaterThanOrEqual(1);
    expect(m.handoffs_completed).toBe(0);
    expect(m.median_days_request_to_handoff).toBeNull();
    await expect(as(STRANGER_COORD, () => t.rpc('mr_pilot_metrics', [org, null]))).rejects.toThrow(/Not authorized/);
    await expect(as(null, () => t.rpc('mr_pilot_metrics', [org, null]))).rejects.toThrow();
  });
});

describe('0009 accepted equipment', () => {
  it('only admins set it; donations and requests outside it are refused by the database', async () => {
    await expect(as(DONOR, () => t.rpc('mr_set_accepted_equipment', [org, ['Walker']]))).rejects.toThrow(/administrators/);
    await as(COORD, () => t.rpc('mr_set_accepted_equipment', [org, ['Walker', 'Rollator']]));
    await expect(as(COORD, () => t.rpc('mr_create_equipment', [org, { type: 'Shower chair', description: 'Shower chair', condition: 'Good', weightCapacity: 300, seatWidth: null, region: 'Charlotte', notes: '' }]))).rejects.toThrow(/does not accept Shower chair/);
    expect(await walker()).toMatch(/^EQ-/);
    await expect(as(COORD, () => t.rpc('mr_create_request', [org, { pseudonym: 'Z.Z.', acceptedTypes: ['Knee scooter'], weightRequirement: 180, seatWidth: null, urgency: 1, region: 'Charlotte', notes: '', verified: true }]))).rejects.toThrow(/does not provide/);
    await as(COORD, () => t.rpc('mr_set_accepted_equipment', [org, ['Manual wheelchair', 'Transport chair', 'Rollator', 'Walker', 'Knee scooter', 'Shower chair']]));
  });
});
