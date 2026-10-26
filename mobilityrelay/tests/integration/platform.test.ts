/**
 * The real production journey against the actual migrations (0001–0003) in
 * embedded PostgreSQL: organization registration and verification, donor
 * donation, inspection, recipient request, verification, matching run,
 * approval, reservation, handoff, completion, notifications, messaging,
 * public discovery privacy and cross-tenant isolation.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createDb, uid } from '../helpers/pg';

const ADMIN = uid(1); // platform administrator
const COORD = uid(2); // organization admin/coordinator
const DONOR = uid(3);
const RECIP = uid(4);
const OTHER = uid(5); // unrelated user
const COORD2 = uid(6); // coordinator of a different organization
let t: Awaited<ReturnType<typeof createDb>>;
let org: string;

const donation = {
  type: 'Walker', description: 'Folding walker with front wheels', condition: 'Good', weightCapacity: 300, seatWidth: null,
  region: 'Charlotte', location: { lat: 35.21234, lng: -80.85678 }, pickupAddress: '123 Private Lane', brand: 'Drive', model: 'Deluxe',
  foldable: true, handleHeightMin: 30, handleHeightMax: 38, wheels: 2, canDeliver: false,
};
const request = { pseudonym: 'J.M.', acceptedTypes: ['Walker'], weightRequirement: 180, seatWidth: null, urgency: 3, region: 'Charlotte', notes: '', needsFoldable: true, handleHeight: 34 };

beforeAll(async () => {
  t = await createDb();
  for (const [id, e] of [[ADMIN, 'admin@p.test'], [COORD, 'coord@p.test'], [DONOR, 'donor@p.test'], [RECIP, 'recip@p.test'], [OTHER, 'other@p.test'], [COORD2, 'coord2@p.test']] as const) await t.addUser(id, e);
  await t.db.query(`insert into public.platform_admins (user_id) values ($1)`, [ADMIN]);
}, 120000);

describe('organizations', () => {
  it('any signed-in user can register an organization; it starts unverified with them as admin', async () => {
    org = (await t.as(COORD, () => t.rpc('mr_register_organization', [{ name: 'Test Reuse Closet', description: 'Lends equipment', publicAddress: '1 Main St, Charlotte', lat: 35.22, lng: -80.84, serviceRegions: ['Charlotte'] }]))) as string;
    const o = await t.as(COORD, () => t.rows<{ verification_status: string }>(`select verification_status from public.organizations where id = $1`, [org]));
    expect(o[0]!.verification_status).toBe('unverified');
    await (t.as(COORD2, () => t.rpc('mr_register_organization', [{ name: 'Other Org' }]))) as string;
  });

  it('anonymous users cannot register organizations', async () => {
    await expect(t.as(null, () => t.rpc('mr_register_organization', [{ name: 'Anon Org' }]))).rejects.toThrow(/permission denied|Sign in/);
  });

  it('unverified organizations cannot receive donations and are hidden from the public directory', async () => {
    await expect(t.as(DONOR, () => t.rpc('mr_submit_donation', [org, donation]))).rejects.toThrow(/not verified/);
    const pub = await t.as(null, () => t.rows(`select * from public.mr_public_organizations()`));
    expect(pub).toHaveLength(0);
  });

  it('only platform administrators can verify; organization admins cannot self-verify', async () => {
    const reqId = await t.as(COORD, () => t.rpc('mr_request_verification', [org, 'We are a registered 501(c)(3) lending closet; EIN on file; contact via our website.']));
    await expect(t.as(COORD, () => t.rpc('mr_review_verification', [reqId, 'approved', 'self']))).rejects.toThrow(/platform administrators/);
    await expect(t.as(COORD, () => t.db.query(`update public.organizations set verification_status = 'verified' where id = $1`, [org]))).rejects.toThrow(/permission denied/);
    const q = await t.as(ADMIN, () => t.rows<{ org_name: string }>(`select * from public.mr_pending_verifications()`));
    expect(q.map((x) => x.org_name)).toContain('Test Reuse Closet');
    await t.as(ADMIN, () => t.rpc('mr_review_verification', [reqId, 'approved', 'Documents checked']));
    const pub = await t.as(null, () => t.rows<{ name: string }>(`select * from public.mr_public_organizations()`));
    expect(pub.map((x) => x.name)).toEqual(['Test Reuse Closet']);
  });
});

// Every item must pass its type-specific checklist before approval (0004/0007).
const CHECKLIST = { frame: 'pass', wheels: 'pass', brakes: 'pass', folding: 'na', parts: 'pass', cleaned: 'pass', capacityLabel: 'pass' };

describe('production journey', () => {
  let eq: string;
  let rq: string;
  let handoff: string;

  it('donor submits a donation: pending, linked to donor, coordinators notified', async () => {
    eq = (await t.as(DONOR, () => t.rpc('mr_submit_donation', [org, donation]))) as string;
    const mine = await t.as(DONOR, () => t.rows<{ id: string; inspection: string }>(`select * from public.mr_my_donations()`));
    expect(mine.map((d) => [d.id, d.inspection])).toEqual([[eq, 'pending']]);
    const n = await t.as(COORD, () => t.rows<{ kind: string }>(`select kind from public.notifications`));
    expect(n.map((x) => x.kind)).toContain('action.required');
  });

  it('pending donations are not publicly listed', async () => {
    const pub = await t.as(null, () => t.rows(`select * from public.mr_public_listings()`));
    expect(pub).toHaveLength(0);
  });

  it('other users cannot see or edit the donation; the donor cannot approve it', async () => {
    const seen = await t.as(OTHER, () => t.rows(`select * from public.equipment where id = $1`, [eq]));
    expect(seen).toHaveLength(0);
    await expect(t.as(OTHER, () => t.rpc('mr_update_my_donation', [org, eq, donation]))).rejects.toThrow(/not found/);
    await expect(t.as(DONOR, () => t.rpc('mr_inspect_equipment', [org, eq, 'approved', '']))).rejects.toThrow(/Not authorized/);
    await expect(t.as(COORD2, () => t.rpc('mr_inspect_equipment', [org, eq, 'approved', '']))).rejects.toThrow(/Not authorized/);
  });

  it('coordinator inspects and approves; the donor is notified; item becomes publicly discoverable at an approximate location only', async () => {
    await t.as(COORD, () => t.rpc('mr_record_inspection', [org, eq, 'approved', 'Frame and brakes checked', CHECKLIST]));
    const n = await t.as(DONOR, () => t.rows<{ kind: string }>(`select kind from public.notifications order by id`));
    expect(n.map((x) => x.kind)).toContain('donation.approved');
    const pub = await t.as(null, () => t.rows<Record<string, unknown>>(`select * from public.mr_public_listings()`));
    expect(pub).toHaveLength(1);
    const row = pub[0]!;
    expect(row.id).toBe(eq);
    expect(row.approx_lat).toBe(35.22); // 35.21234 snapped to a 0.02° grid
    expect(row.approx_lng).toBe(-80.86);
    expect(JSON.stringify(row)).not.toMatch(/Private Lane|35\.21234|donor/);
  });

  it('public search filters work on real inventory', async () => {
    const q = async (sql: string, p: unknown[]) => (await t.as(null, () => t.rows(sql, p))).length;
    expect(await q(`select * from public.mr_public_listings(p_type => 'Walker')`, [])).toBe(1);
    expect(await q(`select * from public.mr_public_listings(p_type => 'Rollator')`, [])).toBe(0);
    expect(await q(`select * from public.mr_public_listings(p_min_capacity => 350)`, [])).toBe(0);
    expect(await q(`select * from public.mr_public_listings(p_handle_height => 34)`, [])).toBe(1);
    expect(await q(`select * from public.mr_public_listings(p_handle_height => 40)`, [])).toBe(0);
    expect(await q(`select * from public.mr_public_listings(p_lat => 35.41, p_lng => -80.58, p_radius_miles => 5)`, [])).toBe(0); // Concord
    expect(await q(`select * from public.mr_public_listings(p_lat => 35.23, p_lng => -80.84, p_radius_miles => 5)`, [])).toBe(1);
    expect(await q(`select * from public.mr_public_listings(p_query => 'drive')`, [])).toBe(1);
  });

  it('recipient submits a request; it waits for verification', async () => {
    rq = (await t.as(RECIP, () => t.rpc('mr_submit_request', [org, request]))) as string;
    const mine = await t.as(RECIP, () => t.rows<{ id: string; verification: string }>(`select * from public.mr_my_requests()`));
    expect(mine.map((r) => [r.id, r.verification])).toEqual([[rq, 'unverified']]);
    const seen = await t.as(OTHER, () => t.rows(`select * from public.requests`));
    expect(seen).toHaveLength(0);
    const seenByOtherOrg = await t.as(COORD2, () => t.rows(`select * from public.requests where org_id = $1`, [org]));
    expect(seenByOtherOrg).toHaveLength(0);
  });

  it('coordinator verifies, runs matching, approves; recipient is notified', async () => {
    await t.as(COORD, () => t.rpc('mr_verify_request', [org, rq]));
    const cost = { fillReward: 100000, urgencyReward: 360, waitingReward: 0, distancePenalty: 0, fitPenalty: 0, total: -100360, miles: 0, seatDiff: 0 };
    const run = await t.as(COORD, () => t.rpc('mr_record_match_run', [org, { mode: 'v2', fillReward: 100000, ms: 1, metrics: { open: 1, filled: 1 }, fcfsMetrics: { filled: 1 }, proposals: [{ equipmentId: eq, requestId: rq, miles: 0.5, cost }] }]));
    handoff = (await t.as(COORD, () => t.rpc('mr_approve_proposal', [org, `${run}-P1`]))) as string;
    const n = await t.as(RECIP, () => t.rows<{ kind: string; body: string }>(`select kind, body from public.notifications order by id`));
    expect(n.map((x) => x.kind)).toEqual(['request.submitted', 'request.verified', 'match.suggested']);
    expect(JSON.stringify(n)).not.toMatch(/donor|Private Lane/);
    // Now held: no longer publicly listed.
    expect(await t.as(null, () => t.rows(`select * from public.mr_public_listings()`))).toHaveLength(0);
  });

  it('a second concurrent approval for the same item is impossible', async () => {
    const rq2 = (await t.as(OTHER, () => t.rpc('mr_submit_request', [org, { ...request, pseudonym: 'K.L.' }]))) as string;
    await t.as(COORD, () => t.rpc('mr_verify_request', [org, rq2]));
    await expect(t.as(COORD, () => t.rpc('mr_approve_override', [org, eq, rq2, 'try to double book']))).rejects.toThrow(/active handoff|not approved and available/);
  });

  it('reservation, handoff and completion persist and notify; recipient sees status and pickup note', async () => {
    await t.as(COORD, () => t.rpc('mr_reserve_handoff', [org, handoff, 3, 'Pick up at 1 Main St, Tue 2pm']));
    let mine = await t.as(RECIP, () => t.rows<{ handoff_status: string; pickup_note: string; org_public_address: string }>(`select * from public.mr_my_requests()`));
    expect(mine[0]!.handoff_status).toBe('reserved');
    expect(mine[0]!.org_public_address).toBe('1 Main St, Charlotte');
    await t.as(COORD, () => t.rpc('mr_hand_off', [org, handoff]));
    await t.as(COORD, () => t.rpc('mr_complete_handoff', [org, handoff]));
    mine = await t.as(RECIP, () => t.rows(`select * from public.mr_my_requests()`));
    expect((mine[0] as unknown as { status: string }).status).toBe('fulfilled');
    const dn = await t.as(DONOR, () => t.rows<{ kind: string }>(`select kind from public.notifications order by id`));
    expect(dn.map((x) => x.kind)).toContain('donation.handed_off');
    const handoffSeenByRecipient = await t.as(RECIP, () => t.rows(`select id from public.handoffs`));
    expect(handoffSeenByRecipient).toHaveLength(1);
  });

  it('messaging is limited to the recipient and the organization', async () => {
    await t.as(RECIP, () => t.rpc('mr_send_message', [org, rq, 'Can I pick up on Wednesday instead?']));
    await t.as(COORD, () => t.rpc('mr_send_message', [org, rq, 'Yes, Wednesday works.']));
    await expect(t.as(OTHER, () => t.rpc('mr_send_message', [org, rq, 'hello']))).rejects.toThrow(/Not allowed/);
    expect(await t.as(OTHER, () => t.rows(`select * from public.request_messages`))).toHaveLength(0);
    expect(await t.as(RECIP, () => t.rows(`select * from public.request_messages`))).toHaveLength(2);
  });

  it('notifications are private and can be marked read', async () => {
    expect(await t.as(OTHER, () => t.rows(`select * from public.notifications where user_id = $1`, [RECIP]))).toHaveLength(0);
    await t.as(RECIP, () => t.rpc('mr_mark_notifications_read', [null]));
    const unread = await t.as(RECIP, () => t.rows(`select * from public.notifications where read_at is null`));
    expect(unread).toHaveLength(0);
  });

  it('public statistics count only real records', async () => {
    const s = await t.as(null, () => t.rows<{ verified_orgs: number; completed_handoffs: number }>(`select * from public.mr_public_stats()`));
    expect(Number(s[0]!.verified_orgs)).toBe(1);
    expect(Number(s[0]!.completed_handoffs)).toBe(1);
  });
});

describe('donor and recipient self-service rules', () => {
  it('donor can edit and withdraw only before review', async () => {
    const id = (await t.as(DONOR, () => t.rpc('mr_submit_donation', [org, { ...donation, description: 'Second walker' }]))) as string;
    await t.as(DONOR, () => t.rpc('mr_update_my_donation', [org, id, { ...donation, description: 'Second walker, edited' }]));
    await t.as(COORD, () => t.rpc('mr_record_inspection', [org, id, 'approved', '', CHECKLIST]));
    await expect(t.as(DONOR, () => t.rpc('mr_update_my_donation', [org, id, donation]))).rejects.toThrow(/already reviewed/);
    await t.as(DONOR, () => t.rpc('mr_withdraw_my_donation', [org, id, 'Moved away']));
    const d = await t.as(DONOR, () => t.rows<{ availability: string }>(`select availability from public.equipment where id = $1`, [id]));
    expect(d[0]!.availability).toBe('withdrawn');
  });

  it('recipient can cancel only their own active request', async () => {
    const id = (await t.as(RECIP, () => t.rpc('mr_submit_request', [org, { ...request, pseudonym: 'Z.Z.' }]))) as string;
    await expect(t.as(OTHER, () => t.rpc('mr_cancel_my_request', [org, id, 'x']))).rejects.toThrow(/not found/);
    await t.as(RECIP, () => t.rpc('mr_cancel_my_request', [org, id, 'Found one elsewhere']));
  });

  it('photo paths must live under the uploader’s own folder', async () => {
    const id = (await t.as(DONOR, () => t.rpc('mr_submit_donation', [org, { ...donation, description: 'Photo test walker' }]))) as string;
    await t.as(DONOR, () => t.rpc('mr_add_photo', [org, id, `${DONOR}/front.jpg`]));
    await expect(t.as(DONOR, () => t.rpc('mr_add_photo', [org, id, `${OTHER}/front.jpg`]))).rejects.toThrow(/Invalid photo path/);
    await expect(t.as(OTHER, () => t.rpc('mr_add_photo', [org, id, `${OTHER}/x.jpg`]))).rejects.toThrow(/Not allowed/);
  });

  it('validation rejects bad donation input', async () => {
    await expect(t.as(DONOR, () => t.rpc('mr_submit_donation', [org, { ...donation, weightCapacity: 5 }]))).rejects.toThrow();
    await expect(t.as(DONOR, () => t.rpc('mr_submit_donation', [org, { ...donation, handleHeightMin: 40, handleHeightMax: 30 }]))).rejects.toThrow(/Handle height/);
    await expect(t.as(DONOR, () => t.rpc('mr_submit_donation', [org, { ...donation, brand: '<script>' }]))).rejects.toThrow(/may not contain/);
  });

  it('organization settings: only admins, weights range-checked', async () => {
    await expect(t.as(DONOR, () => t.rpc('mr_update_org_settings', [org, { description: 'x' }]))).rejects.toThrow(/administrators/);
    await expect(t.as(COORD, () => t.rpc('mr_update_org_settings', [org, { weights: { urgency: 99999 } }]))).rejects.toThrow(/allowed ranges/);
    await t.as(COORD, () => t.rpc('mr_update_org_settings', [org, { weights: { match: 100000, urgency: 150, waiting: 2, mile: 1, seatInch: 4 } }]));
  });

  it('account deletion detaches identity and removes personal data', async () => {
    const id = (await t.as(OTHER, () => t.rpc('mr_submit_request', [org, { ...request, pseudonym: 'D.D.' }]))) as string;
    await t.as(OTHER, () => t.rpc('mr_delete_my_account', []));
    const left = await t.rows<{ recipient_user_id: string | null; status: string }>(`select recipient_user_id, status from public.requests where org_id = $1 and id = $2`, [org, id]);
    expect(left[0]).toEqual({ recipient_user_id: null, status: 'cancelled' });
    expect(await t.rows(`select * from auth.users where id = $1`, [OTHER])).toHaveLength(0);
  });
});
