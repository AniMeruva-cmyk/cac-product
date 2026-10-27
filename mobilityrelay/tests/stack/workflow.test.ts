/**
 * The full organization workflow through the real APIs, as a pilot would run
 * it, including the unhappy paths; pilot metrics checked against what was
 * actually done, and isolated from another organization's records.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { anon, configured, rpc } from './helpers';
import { CHECKLIST, donation, request, world } from './world';

const DB = process.env.STACK_DB_URL ?? '';
const sql = (q: string) => execFileSync('psql', [DB, '-qAtX', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();

describe.skipIf(!configured)('organization workflow end to end (real APIs)', () => {
  let w: Awaited<ReturnType<typeof world>>;
  const metrics = () => rpc<Record<string, number | null>>(w.coordA.sb, 'mr_pilot_metrics', { p_org: w.orgA });
  beforeAll(async () => {
    w = await world();
  });

  it('settings: accepted equipment, service area, reservation window, policy weights within safe ranges', async () => {
    await rpc(w.adminA.sb, 'mr_set_accepted_equipment', { p_org: w.orgA, p_types: ['Walker', 'Rollator', 'Manual wheelchair'] });
    await rpc(w.adminA.sb, 'mr_update_org_settings', { p_org: w.orgA, p: { serviceRegions: ['Charlotte', 'Concord'], reservationDays: 5, weights: { urgency: 150, waiting: 2, mile: 1, seatInch: 4, preference: 15, deadline: 10 } } });
    expect((await w.adminA.sb.rpc('mr_update_org_settings', { p_org: w.orgA, p: { weights: { urgency: 99999 } } })).error).not.toBeNull();
    expect((await w.donor.sb.rpc('mr_submit_donation', { p_org: w.orgA, p: { ...donation, type: 'Shower chair', seatWidth: 16 } })).error?.message).toMatch(/does not accept/);
  });

  it('happy path: donation → inspection → approval → verified request → match run → coordinator approval → reservation → handoff → completion', async () => {
    const eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: donation });
    expect((await anon().rpc('mr_public_listings')).data?.some((l: { id: string }) => l.id === eq)).toBe(false); // not public before inspection
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'approved', p_notes: 'Frame and brakes checked', p_checklist: CHECKLIST });
    expect((await anon().rpc('mr_public_listings')).data?.some((l: { id: string }) => l.id === eq)).toBe(true);
    const rq = await rpc<string>(w.recip.sb, 'mr_submit_request', { p_org: w.orgA, p: request });
    // unverified requests cannot be matched
    await rpc(w.coordA.sb, 'mr_record_match_run', { p_org: w.orgA, p: { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: eq, requestId: rq, miles: 1, cost: {} }] } });
    const p0 = sql(`select id from public.proposed_matches where org_id = '${w.orgA}' and request_id = '${rq}' order by id desc limit 1`);
    expect((await w.coordA.sb.rpc('mr_approve_proposal', { p_org: w.orgA, p_proposal: p0 })).error).not.toBeNull();
    await rpc(w.coordA.sb, 'mr_verify_request', { p_org: w.orgA, p_id: rq });
    await rpc(w.coordA.sb, 'mr_record_match_run', { p_org: w.orgA, p: { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: eq, requestId: rq, miles: 1, cost: {} }] } });
    const p1 = sql(`select id from public.proposed_matches where org_id = '${w.orgA}' and request_id = '${rq}' and status = 'proposed' order by id desc limit 1`);
    const ho = await rpc<string>(w.coordA.sb, 'mr_approve_proposal', { p_org: w.orgA, p_proposal: p1 });
    await rpc(w.coordA.sb, 'mr_reserve_handoff', { p_org: w.orgA, p_id: ho, p_days: 3, p_note: 'Tuesday 10am' });
    await rpc(w.coordA.sb, 'mr_hand_off', { p_org: w.orgA, p_id: ho });
    await rpc(w.coordA.sb, 'mr_complete_handoff', { p_org: w.orgA, p_id: ho });
    expect(sql(`select status from public.requests where org_id = '${w.orgA}' and id = '${rq}'`)).toBe('fulfilled');
    expect(sql(`select availability from public.equipment where org_id = '${w.orgA}' and id = '${eq}'`)).toBe('handed_off');
    expect(sql(`select decided_by_id from public.proposed_matches where org_id = '${w.orgA}' and id = '${p1}'`)).toBe(w.coordA.id);
    const m = await metrics();
    expect(m).toMatchObject({ handoffs_completed: 1, matches_approved: 1, manual_overrides: 0, median_days_sample: 1, handoffs_missing_dates: 0 });
    expect(m.median_days_request_to_handoff).not.toBeNull();
  });

  it('cancellation needs a reason; it is counted with that reason and both sides return to the pool', async () => {
    const eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: { ...donation, description: 'Walker two' } });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    const rq = await rpc<string>(w.recip2.sb, 'mr_submit_request', { p_org: w.orgA, p: { ...request, pseudonym: 'K.L.' } });
    await rpc(w.coordA.sb, 'mr_verify_request', { p_org: w.orgA, p_id: rq });
    const ho = await rpc<string>(w.coordA.sb, 'mr_approve_override', { p_org: w.orgA, p_equipment: eq, p_request: rq, p_reason: 'Coordinator knows the family needs it this week' });
    expect((await w.coordA.sb.rpc('mr_cancel_handoff', { p_org: w.orgA, p_id: ho, p_reason: '' })).error).not.toBeNull();
    await rpc(w.coordA.sb, 'mr_cancel_handoff', { p_org: w.orgA, p_id: ho, p_reason: 'Recipient found another walker' });
    expect(sql(`select availability from public.equipment where org_id = '${w.orgA}' and id = '${eq}'`)).toBe('available');
    expect(sql(`select status from public.requests where org_id = '${w.orgA}' and id = '${rq}'`)).toBe('active');
    const m = await metrics();
    expect(m.manual_overrides).toBe(1);
    expect(m.handoffs_cancelled).toBe(1);
    expect(JSON.stringify(m.cancellation_reasons)).toContain('Recipient found another walker');
  });

  it.skipIf(!DB)('an expired reservation releases both sides automatically before the next run', async () => {
    const eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: { ...donation, description: 'Walker three' } });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    const rq = await rpc<string>(w.recip.sb, 'mr_submit_request', { p_org: w.orgA, p: { ...request, pseudonym: 'P.Q.' } });
    await rpc(w.coordA.sb, 'mr_verify_request', { p_org: w.orgA, p_id: rq });
    const ho = await rpc<string>(w.coordA.sb, 'mr_approve_override', { p_org: w.orgA, p_equipment: eq, p_request: rq, p_reason: 'test' });
    await rpc(w.coordA.sb, 'mr_reserve_handoff', { p_org: w.orgA, p_id: ho, p_days: 1, p_note: '' });
    sql(`update public.handoffs set reserved_until = now() - interval '1 hour' where org_id = '${w.orgA}' and id = '${ho}'`); // time passes
    expect(await rpc<number>(w.coordA.sb, 'mr_expire_due', { p_org: w.orgA })).toBe(1);
    expect(sql(`select status from public.handoffs where org_id = '${w.orgA}' and id = '${ho}'`)).toBe('expired');
    expect(sql(`select availability from public.equipment where org_id = '${w.orgA}' and id = '${eq}'`)).toBe('available');
    expect((await metrics()).handoffs_expired).toBe(1);
  });

  it('rejected equipment is never matchable, even by override', async () => {
    const eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: { ...donation, description: 'Walker four' } });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'rejected', p_notes: 'cracked frame', p_checklist: { ...CHECKLIST, frame: 'fail' } });
    const rq = await rpc<string>(w.recip2.sb, 'mr_submit_request', { p_org: w.orgA, p: { ...request, pseudonym: 'R.S.' } });
    await rpc(w.coordA.sb, 'mr_verify_request', { p_org: w.orgA, p_id: rq });
    expect((await w.coordA.sb.rpc('mr_approve_override', { p_org: w.orgA, p_equipment: eq, p_request: rq, p_reason: 'Coordinator judgment after a call' })).error?.message).toMatch(/not approved|inspection|eligible|rejected/i);
  });

  it('changed requirements make an open proposal stale, and a stale proposal cannot be approved', async () => {
    const eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: { ...donation, description: 'Walker five' } });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    const rq = await rpc<string>(w.recip.sb, 'mr_submit_request', { p_org: w.orgA, p: { ...request, pseudonym: 'T.U.' } });
    await rpc(w.coordA.sb, 'mr_verify_request', { p_org: w.orgA, p_id: rq });
    await rpc(w.coordA.sb, 'mr_record_match_run', { p_org: w.orgA, p: { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: eq, requestId: rq, miles: 1, cost: {} }] } });
    const p = sql(`select id from public.proposed_matches where org_id = '${w.orgA}' and request_id = '${rq}' and status = 'proposed'`);
    await rpc(w.coordA.sb, 'mr_set_request_needs', { p_org: w.orgA, p_id: rq, p: { needsFoldable: true, handleHeight: 37, maxOverallWidth: 20 } });
    expect(sql(`select status from public.proposed_matches where org_id = '${w.orgA}' and id = '${p}'`)).toBe('stale');
    expect((await w.coordA.sb.rpc('mr_approve_proposal', { p_org: w.orgA, p_proposal: p })).error).not.toBeNull();
  });

  it('missing measurements are refused when they are required, never assumed', async () => {
    const eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: { ...donation, description: 'Walker six', handleHeightMin: null, handleHeightMax: null } });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    const rq = await rpc<string>(w.recip2.sb, 'mr_submit_request', { p_org: w.orgA, p: { ...request, pseudonym: 'V.W.', handleHeight: 34 } });
    await rpc(w.coordA.sb, 'mr_verify_request', { p_org: w.orgA, p_id: rq });
    const why = await rpc<string | null>(w.coordA.sb, 'mr_check_pair', { p_org: w.orgA, p_equipment: eq, p_request: rq });
    expect(why).toMatch(/not recorded/);
    expect((await w.coordA.sb.rpc('mr_approve_override', { p_org: w.orgA, p_equipment: eq, p_request: rq, p_reason: 'Coordinator judgment after a call' })).error?.message).toMatch(/not recorded/);
  });

  it('a person cannot hold more than five open requests (duplicates are limited)', async () => {
    const errs: (string | undefined)[] = [];
    for (let i = 0; i < 6; i++) errs.push((await w.recip.sb.rpc('mr_submit_request', { p_org: w.orgA, p: { ...request, pseudonym: `D.${String.fromCharCode(65 + i)}.` } })).error?.message);
    expect(errs.some((e) => /5 open requests/.test(e ?? ''))).toBe(true);
  });

  it('pausing intake (organization deactivation) refuses new donations and requests', async () => {
    await rpc(w.adminA.sb, 'mr_update_org_settings', { p_org: w.orgA, p: { acceptsDonations: false, acceptsRequests: false } });
    expect((await w.donor2.sb.rpc('mr_submit_donation', { p_org: w.orgA, p: donation })).error).not.toBeNull();
    expect((await w.recip2.sb.rpc('mr_submit_request', { p_org: w.orgA, p: { ...request, pseudonym: 'Y.Z.' } })).error).not.toBeNull();
    await rpc(w.adminA.sb, 'mr_update_org_settings', { p_org: w.orgA, p: { acceptsDonations: true, acceptsRequests: true } });
  });

  it('concurrent approvals: the same item can be handed to only one request, even when approvals race', async () => {
    const eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: { ...donation, description: 'Race walker' } });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    const reqs: string[] = [];
    for (const ps of ['C.A.', 'C.B.']) {
      // staff-entered, already verified requests (keeps this test independent of per-person request limits)
      reqs.push(await rpc<string>(w.coordA.sb, 'mr_create_request', { p_org: w.orgA, p: { ...request, pseudonym: ps, verified: true } }));
    }
    // two coordinator sessions approve different pairings for the same item at the same moment
    const res = await Promise.all(reqs.map((rq) => w.coordA.sb.rpc('mr_approve_override', { p_org: w.orgA, p_equipment: eq, p_request: rq, p_reason: 'Race condition test' })));
    expect(res.filter((r) => !r.error)).toHaveLength(1);
    expect(Number(sql(`select count(*) from public.handoffs where org_id = '${w.orgA}' and equipment_id = '${eq}' and status in ('approved','reserved','handed_off')`))).toBe(1);
    // the same proposal approved twice at once yields one handoff
    const eq2 = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: { ...donation, description: 'Race walker 2' } });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq2, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    const loser = res.findIndex((r) => r.error);
    await rpc(w.coordA.sb, 'mr_record_match_run', { p_org: w.orgA, p: { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: eq2, requestId: reqs[loser]!, miles: 1, cost: {} }] } });
    const p = sql(`select id from public.proposed_matches where org_id = '${w.orgA}' and equipment_id = '${eq2}' and status = 'proposed'`);
    const twice = await Promise.all([1, 2].map(() => w.coordA.sb.rpc('mr_approve_proposal', { p_org: w.orgA, p_proposal: p })));
    expect(twice.filter((r) => !r.error)).toHaveLength(1);
    expect(Number(sql(`select count(*) from public.handoffs where org_id = '${w.orgA}' and equipment_id = '${eq2}'`))).toBe(1);
  });

  it('pilot metrics count only this organization’s records', async () => {
    const before = await rpc<Record<string, number>>(w.adminB.sb, 'mr_pilot_metrics', { p_org: w.orgB });
    expect(before.donations_received).toBe(0);
    expect(before.handoffs_completed).toBe(0);
    const a = await metrics();
    expect(a.donations_received).toBeGreaterThanOrEqual(6);
    expect(Number(sql(`select count(*) from public.equipment where org_id = '${w.orgA}'`))).toBe(a.donations_received);
  });
});
