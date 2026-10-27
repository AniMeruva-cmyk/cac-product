/**
 * Row-level security and function authorization through the real PostgREST API,
 * using real Auth tokens: what a modified client could try by changing URLs,
 * request bodies, IDs or RPC arguments.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { anon, configured, rpc } from './helpers';
import { CHECKLIST, donation, request, world } from './world';

const TABLES = ['organizations', 'memberships', 'equipment', 'requests', 'handoffs', 'proposed_matches', 'match_runs', 'audit_events', 'inspections', 'reservations', 'vetoes', 'id_counters',
  'equipment_photos', 'notifications', 'platform_admins', 'profiles', 'request_messages', 'saved_listings', 'verification_requests', 'rate_limit_config', 'rate_limit_hits'];

describe.skipIf(!configured)('row-level security (real PostgREST + Auth)', () => {
  let w: Awaited<ReturnType<typeof world>>;
  let eq: string;
  let rq: string;
  beforeAll(async () => {
    w = await world();
    eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: donation });
    rq = await rpc<string>(w.recip.sb, 'mr_submit_request', { p_org: w.orgA, p: request });
    await rpc(w.recip.sb, 'mr_send_message', { p_org: w.orgA, p_request: rq, p_body: 'When can I pick it up?' });
  });

  it('staff of another organization, other donors and recipients, and visitors read none of organization A’s private rows', async () => {
    for (const [who, sb] of [['adminB', w.adminB.sb], ['donor2', w.donor2.sb], ['recip2', w.recip2.sb], ['anon', anon()]] as const) {
      for (const t of ['memberships', 'equipment', 'requests', 'handoffs', 'proposed_matches', 'match_runs', 'audit_events', 'inspections', 'equipment_photos', 'request_messages', 'verification_requests']) {
        const { data, error } = await sb.from(t).select('*').eq('org_id', w.orgA);
        expect({ who, t, rows: error ? 0 : data!.length }).toEqual({ who, t, rows: 0 });
      }
    }
  });

  it('organization A’s coordinator does see them (the policy is not simply "deny all")', async () => {
    expect((await w.coordA.sb.from('equipment').select('id').eq('org_id', w.orgA)).data!.length).toBeGreaterThan(0);
    expect((await w.coordA.sb.from('requests').select('id').eq('org_id', w.orgA)).data!.length).toBeGreaterThan(0);
  });

  it('no table accepts direct inserts, updates or deletes from any signed-in user or visitor', async () => {
    for (const sb of [w.adminA.sb, w.donor.sb, anon()]) {
      for (const t of TABLES) {
        const ins = await sb.from(t).insert({ org_id: w.orgA });
        expect({ t, insertBlocked: Boolean(ins.error) }).toEqual({ t, insertBlocked: true });
        const upd = await sb.from(t).update({ org_id: w.orgB }).eq('org_id', w.orgA).select();
        expect({ t, updated: upd.error ? 0 : upd.data!.length }).toEqual({ t, updated: 0 });
        const del = await sb.from(t).delete().eq('org_id', w.orgA).select();
        expect({ t, deleted: del.error ? 0 : del.data!.length }).toEqual({ t, deleted: 0 });
      }
    }
    expect((await w.coordA.sb.from('equipment').select('id').eq('org_id', w.orgA)).data!.length).toBeGreaterThan(0);
  });

  it('a donor sees only their own pickup address; others never see it', async () => {
    const staff = (await w.coordA.sb.from('equipment').select('pickup_address').eq('org_id', w.orgA).eq('id', eq)).data!;
    expect(staff[0]!.pickup_address).toBe('123 Private Lane'); // the receiving organization needs it for pickup
    expect(JSON.stringify(await rpc(w.donor2.sb, 'mr_my_donations'))).not.toContain('123 Private Lane');
    const pub = await anon().rpc('mr_public_listings');
    expect(JSON.stringify(pub.data ?? [])).not.toContain('123 Private Lane');
  });

  it('changing the organization id in RPC arguments does not grant access', async () => {
    const attempts: [string, Record<string, unknown>][] = [
      ['mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'approved', p_notes: 'x', p_checklist: CHECKLIST }],
      ['mr_verify_request', { p_org: w.orgA, p_id: rq }],
      ['mr_approve_override', { p_org: w.orgA, p_equipment: eq, p_request: rq, p_reason: 'x' }],
      ['mr_update_org_settings', { p_org: w.orgA, p: { description: 'hijacked' } }],
      ['mr_add_member_by_email', { p_org: w.orgA, p_email: w.adminB.email, p_role: 'admin' }],
      ['mr_set_accepted_equipment', { p_org: w.orgA, p_types: ['Walker'] }],
      ['mr_org_members', { p_org: w.orgA }],
      ['mr_pilot_metrics', { p_org: w.orgA }],
      ['mr_set_availability', { p_org: w.orgA, p_id: eq, p_to: 'withdrawn', p_reason: 'x' }],
    ];
    for (const sb of [w.adminB.sb, w.donor.sb, w.recip.sb]) {
      for (const [fn, args] of attempts) {
        const { error } = await sb.rpc(fn, args);
        expect({ fn, refused: Boolean(error) }).toEqual({ fn, refused: true });
      }
    }
  });

  it('a coordinator cannot do admin-only things in their own organization', async () => {
    for (const [fn, args] of [
      ['mr_add_member_by_email', { p_org: w.orgA, p_email: w.donor2.email, p_role: 'admin' }],
      ['mr_update_org_settings', { p_org: w.orgA, p: { description: 'x' } }],
      ['mr_set_accepted_equipment', { p_org: w.orgA, p_types: ['Walker'] }],
      ['mr_remove_member', { p_org: w.orgA, p_user: w.adminA.id }],
    ] as const) expect({ fn, refused: Boolean((await w.coordA.sb.rpc(fn, args)).error) }).toEqual({ fn, refused: true });
  });

  it('only a platform administrator can verify organizations', async () => {
    const org = await rpc<string>(w.donor2.sb, 'mr_register_organization', { p: { name: 'Self-made Org' } });
    const req = await rpc<number>(w.donor2.sb, 'mr_request_verification', { p_org: org, p_evidence: 'We are a real loan closet, please verify us.' });
    for (const sb of [w.donor2.sb, w.adminA.sb, w.coordA.sb]) expect((await sb.rpc('mr_review_verification', { p_request: req, p_decision: 'approved', p_notes: '' })).error).not.toBeNull();
    expect((await w.donor2.sb.rpc('mr_pending_verifications')).error).not.toBeNull();
  });

  it('a recipient cannot read or post to another recipient’s request thread', async () => {
    expect((await w.recip2.sb.rpc('mr_send_message', { p_org: w.orgA, p_request: rq, p_body: 'hi' })).error).not.toBeNull();
    expect((await w.recip2.sb.from('request_messages').select('*')).data ?? []).toEqual([]);
    expect(JSON.stringify(await rpc(w.recip2.sb, 'mr_my_requests'))).not.toContain(rq);
  });

  it('notifications are private to their recipient', async () => {
    const theirs = (await w.donor.sb.from('notifications').select('id, user_id')).data!;
    expect(theirs.length).toBeGreaterThan(0);
    expect(theirs.every((n) => n.user_id === w.donor.id)).toBe(true);
    expect((await w.donor2.sb.from('notifications').select('id').eq('user_id', w.donor.id)).data).toEqual([]);
  });

  it('the rate limiter cannot be used or read from a browser', async () => {
    expect((await anon().rpc('mr_rate_hit', { p_secret: 'guess-guess-guess-guess-guess', p_key: 'search:1.2.3.4', p_window_seconds: 60, p_limit: 5 })).error?.message).toMatch(/not authorized/);
    expect((await w.adminA.sb.from('rate_limit_config').select('*')).error).not.toBeNull();
  });
});
