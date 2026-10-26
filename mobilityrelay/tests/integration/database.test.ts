/**
 * Runs the real Supabase migrations against an embedded PostgreSQL (PGlite)
 * with a minimal stand-in for Supabase's `auth` schema, then checks
 * authorization, tenant isolation, constraints and state transitions.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
let db: PGlite;
let orgA: string;
let orgB: string;

async function asUser<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`);
  await db.exec(uid ? 'set role authenticated' : 'set role anon');
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}
const q1 = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0] as T;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(', ');
  const r = await db.query<Record<string, unknown>>(`select public.${fn}(${ph}) as v`, args);
  return r.rows[0]!.v;
};

const walker = { type: 'Walker', description: 'Folding walker', condition: 'Good', weightCapacity: 300, seatWidth: null, region: 'Charlotte', location: null, notes: '' };
const walkerReq = { pseudonym: 'Z.Q.', acceptedTypes: ['Walker'], weightRequirement: 180, seatWidth: null, urgency: 3, region: 'Charlotte', notes: '', verified: true };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  for (const f of ['0001_schema.sql', '0002_functions.sql']) {
    await db.exec(readFileSync(path.join(__dirname, '../../supabase/migrations', f), 'utf8'));
  }
  await db.query(`insert into auth.users (id, email) values ($1, 'a@coord.test'), ($2, 'b@coord.test')`, [A, B]);
  orgA = (await q1<{ v: string }>(`select public.mr_bootstrap_organization('Org A', 'a@coord.test') as v`)).v;
  orgB = (await q1<{ v: string }>(`select public.mr_bootstrap_organization('Org B', 'b@coord.test') as v`)).v;
}, 120000);

describe('database security', () => {
  it('anonymous users cannot read anything', async () => {
    await expect(asUser(null, () => db.query('select * from public.equipment'))).rejects.toThrow(/permission denied/);
  });

  it('members cannot write tables directly; only through server functions', async () => {
    await expect(
      asUser(A, () => db.query(`insert into public.equipment (org_id, id, type, description, condition, weight_capacity, region) values ($1, 'EQ-9', 'Walker', 'x x x', 'Good', 300, 'Charlotte')`, [orgA])),
    ).rejects.toThrow(/permission denied/);
    const id = await asUser(A, () => rpc('mr_create_equipment', [orgA, walker]));
    await expect(asUser(A, () => db.query(`update public.equipment set inspection = 'approved' where id = $1`, [id]))).rejects.toThrow(/permission denied/);
  });

  it('new equipment is never auto-approved, even if the payload says so', async () => {
    const id = await asUser(A, () => rpc('mr_create_equipment', [orgA, { ...walker, inspection: 'approved' }]));
    const row = await asUser(A, () => q1<{ inspection: string }>(`select inspection from public.equipment where org_id = $1 and id = $2`, [orgA, id]));
    expect(row.inspection).toBe('pending');
  });

  it('organizations are isolated: B cannot read or modify A', async () => {
    await asUser(A, () => rpc('mr_create_equipment', [orgA, walker]));
    const seen = await asUser(B, () => db.query(`select * from public.equipment where org_id = $1`, [orgA]));
    expect(seen.rows).toHaveLength(0);
    const orgs = await asUser(B, () => db.query<{ name: string }>(`select name from public.organizations`));
    expect(orgs.rows.map((r) => r.name)).toEqual(['Org B']);
    const reverse = await asUser(A, () => db.query(`select * from public.audit_events where org_id = $1`, [orgB]));
    expect(reverse.rows).toHaveLength(0);
    await expect(asUser(B, () => rpc('mr_create_equipment', [orgA, walker]))).rejects.toThrow(/Not authorized/);
    await expect(asUser(B, () => rpc('mr_inspect_equipment', [orgA, 'EQ-1001', 'approved', '']))).rejects.toThrow(/Not authorized/);
  });

  it('clients cannot call the bootstrap function', async () => {
    await expect(asUser(A, () => db.query(`select public.mr_bootstrap_organization('X', 'a@coord.test')`))).rejects.toThrow(/permission denied/);
  });

  it('coordinators cannot add members; admins can', async () => {
    await db.query(`insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000cc', 'c@coord.test')`);
    await asUser(A, () => rpc('mr_add_member', [orgA, 'c@coord.test', 'coordinator']));
    await expect(asUser('00000000-0000-4000-8000-0000000000cc', () => rpc('mr_add_member', [orgA, 'b@coord.test', 'admin']))).rejects.toThrow(/administrators/);
  });

  it('rejects invalid input through constraints and validation', async () => {
    await expect(asUser(A, () => rpc('mr_create_equipment', [orgA, { ...walker, weightCapacity: 20 }]))).rejects.toThrow();
    await expect(asUser(A, () => rpc('mr_create_equipment', [orgA, { ...walker, type: 'Manual wheelchair' }]))).rejects.toThrow(/equipment_seat_rule/);
    await expect(asUser(A, () => rpc('mr_create_equipment', [orgA, { ...walker, region: 'Atlantis' }]))).rejects.toThrow();
    await expect(asUser(A, () => rpc('mr_create_request', [orgA, { ...walkerReq, pseudonym: 'John Smith' }]))).rejects.toThrow(/full name/);
    await expect(asUser(A, () => rpc('mr_create_request', [orgA, { ...walkerReq, notes: 'after stroke' }]))).rejects.toThrow(/medical/);
    await expect(asUser(A, () => rpc('mr_create_request', [orgA, { ...walkerReq, pseudonym: '555-1234-99' }]))).rejects.toThrow();
  });
});

describe('database workflow', () => {
  it('runs approve → reserve → hand off → complete and blocks double booking and skipped states', async () => {
    const eq = (await asUser(A, () => rpc('mr_create_equipment', [orgA, walker]))) as string;
    const r1 = (await asUser(A, () => rpc('mr_create_request', [orgA, walkerReq]))) as string;
    const r2 = (await asUser(A, () => rpc('mr_create_request', [orgA, { ...walkerReq, pseudonym: 'Y.Y.' }]))) as string;
    // Pending equipment cannot be assigned.
    await expect(asUser(A, () => rpc('mr_approve_override', [orgA, eq, r1, 'test']))).rejects.toThrow(/not approved/);
    await asUser(A, () => rpc('mr_inspect_equipment', [orgA, eq, 'approved', 'ok']));
    // A run proposing the item for BOTH requests (a forged client payload) still cannot double book.
    const cost = { fillReward: 100000, urgencyReward: 360, waitingReward: 0, distancePenalty: 0, fitPenalty: 0, total: -100360, miles: 0, seatDiff: 0 };
    const run = (await asUser(A, () =>
      rpc('mr_record_match_run', [orgA, { mode: 'v2', fillReward: 100000, ms: 1, metrics: { open: 2, filled: 1 }, fcfsMetrics: { filled: 1 }, proposals: [{ equipmentId: eq, requestId: r1, miles: 0, cost }] }]),
    )) as string;
    const h = (await asUser(A, () => rpc('mr_approve_proposal', [orgA, `${run}-P1`]))) as string;
    await expect(asUser(A, () => rpc('mr_approve_override', [orgA, eq, r2, 'second']))).rejects.toThrow(/active handoff|not approved and available/);
    // Cannot skip states.
    await expect(asUser(A, () => rpc('mr_complete_handoff', [orgA, h]))).rejects.toThrow(/cannot move/);
    await expect(asUser(A, () => rpc('mr_hand_off', [orgA, h]))).rejects.toThrow(/cannot move/);
    await asUser(A, () => rpc('mr_reserve_handoff', [orgA, h, 3, 'Tue 2pm']));
    await asUser(A, () => rpc('mr_hand_off', [orgA, h]));
    await asUser(A, () => rpc('mr_complete_handoff', [orgA, h]));
    const row = await asUser(A, () => q1<{ status: string; history: { status: string }[] }>(`select status, history from public.handoffs where org_id = $1 and id = $2`, [orgA, h]));
    expect(row.status).toBe('completed');
    expect(row.history.map((x) => x.status)).toEqual(['proposed', 'approved', 'reserved', 'handed_off', 'completed']);
    const e = await asUser(A, () => q1<{ availability: string }>(`select availability from public.equipment where org_id = $1 and id = $2`, [orgA, eq]));
    expect(e.availability).toBe('handed_off');
    const rq = await asUser(A, () => q1<{ status: string }>(`select status from public.requests where org_id = $1 and id = $2`, [orgA, r1]));
    expect(rq.status).toBe('fulfilled');
    const audit = await asUser(A, () => db.query<{ action: string }>(`select action from public.audit_events where org_id = $1 and entity_id = $2 order by id`, [orgA, h]));
    expect(audit.rows.map((x) => x.action)).toEqual(['handoff.approved', 'handoff.reserved', 'handoff.handed_off', 'handoff.completed']);
  });

  it('server re-validates compatibility on approval (forged proposals are refused)', async () => {
    const eq = (await asUser(A, () => rpc('mr_create_equipment', [orgA, walker]))) as string;
    await asUser(A, () => rpc('mr_inspect_equipment', [orgA, eq, 'approved', '']));
    const heavy = (await asUser(A, () => rpc('mr_create_request', [orgA, { ...walkerReq, pseudonym: 'H.H.', weightRequirement: 450 }]))) as string;
    const run = (await asUser(A, () =>
      rpc('mr_record_match_run', [orgA, { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: eq, requestId: heavy, miles: 0, cost: {} }] }]),
    )) as string;
    await expect(asUser(A, () => rpc('mr_approve_proposal', [orgA, `${run}-P1`]))).rejects.toThrow(/no longer qualifies/);
  });

  it('the unique index prevents two active handoffs for one item even if a function were bypassed', async () => {
    const eq = (await asUser(A, () => rpc('mr_create_equipment', [orgA, walker]))) as string;
    await asUser(A, () => rpc('mr_inspect_equipment', [orgA, eq, 'approved', '']));
    const r1 = (await asUser(A, () => rpc('mr_create_request', [orgA, walkerReq]))) as string;
    const r2 = (await asUser(A, () => rpc('mr_create_request', [orgA, { ...walkerReq, pseudonym: 'U.U.' }]))) as string;
    await db.query(`insert into public.handoffs (org_id, id, equipment_id, request_id, status) values ($1, 'HO-X1', $2, $3, 'approved')`, [orgA, eq, r1]);
    await expect(db.query(`insert into public.handoffs (org_id, id, equipment_id, request_id, status) values ($1, 'HO-X2', $2, $3, 'approved')`, [orgA, eq, r2])).rejects.toThrow(/duplicate key|unique/);
  });

  it('expired reservations release the item and request', async () => {
    const eq = (await asUser(A, () => rpc('mr_create_equipment', [orgA, walker]))) as string;
    await asUser(A, () => rpc('mr_inspect_equipment', [orgA, eq, 'approved', '']));
    const r = (await asUser(A, () => rpc('mr_create_request', [orgA, { ...walkerReq, pseudonym: 'E.E.' }]))) as string;
    const h = (await asUser(A, () => rpc('mr_approve_override', [orgA, eq, r, 'test expiry']))) as string;
    await asUser(A, () => rpc('mr_reserve_handoff', [orgA, h, 1, '']));
    await db.query(`update public.handoffs set reserved_until = now() - interval '1 hour' where org_id = $1 and id = $2`, [orgA, h]);
    const n = await asUser(A, () => rpc('mr_expire_due', [orgA]));
    expect(n).toBe(1);
    const e = await asUser(A, () => q1<{ availability: string }>(`select availability from public.equipment where org_id = $1 and id = $2`, [orgA, eq]));
    expect(e.availability).toBe('available');
    const res = await asUser(A, () => q1<{ released_at: string | null }>(`select released_at from public.reservations where org_id = $1 and handoff_id = $2`, [orgA, h]));
    expect(res.released_at).not.toBeNull();
  });

  it('rejected proposals become vetoes that block approval of that pair', async () => {
    const eq = (await asUser(A, () => rpc('mr_create_equipment', [orgA, walker]))) as string;
    await asUser(A, () => rpc('mr_inspect_equipment', [orgA, eq, 'approved', '']));
    const r = (await asUser(A, () => rpc('mr_create_request', [orgA, { ...walkerReq, pseudonym: 'V.V.' }]))) as string;
    const run = (await asUser(A, () =>
      rpc('mr_record_match_run', [orgA, { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: eq, requestId: r, miles: 0, cost: {} }] }]),
    )) as string;
    await asUser(A, () => rpc('mr_reject_proposal', [orgA, `${run}-P1`, 'recipient declined']));
    await expect(asUser(A, () => rpc('mr_approve_override', [orgA, eq, r, 'try anyway']))).rejects.toThrow(/rejected this pairing/);
  });
});
