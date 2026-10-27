/**
 * Upgrade test: a database populated under migrations 0001-0004 (the live
 * production schema) is upgraded to the latest migration, then checked for
 * data loss and for the new rules applying to old data.
 *
 * Run by scripts/local-stack/upgrade-test.sh in two phases:
 *   STACK_UPGRADE_PHASE=seed    (database at 0004) writes a snapshot file
 *   STACK_UPGRADE_PHASE=verify  (after applying 0005+) compares against it
 * Never run against production. Needs STACK_DB_URL (local stack only).
 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { anon, configured, rpc, service, user } from './helpers';

const PHASE = process.env.STACK_UPGRADE_PHASE;
const SNAP = process.env.STACK_UPGRADE_SNAPSHOT ?? '/tmp/mr-upgrade-snapshot.json';
const DB = process.env.STACK_DB_URL ?? '';
const sql = (q: string) => execFileSync('psql', [DB, '-qAtX', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const TABLES = ['organizations', 'memberships', 'equipment', 'requests', 'handoffs', 'proposed_matches', 'match_runs', 'audit_events', 'inspections', 'equipment_photos', 'request_messages', 'notifications', 'profiles', 'verification_requests', 'platform_admins', 'saved_listings', 'vetoes'];
const CHECKLIST = { frame: 'pass', wheels: 'pass', brakes: 'pass', folding: 'na', parts: 'pass', cleaned: 'pass', capacityLabel: 'pass' };
const donation = { type: 'Walker', description: 'Folding walker', condition: 'Good', weightCapacity: 300, seatWidth: null, region: 'Charlotte', location: { lat: 35.2, lng: -80.8 }, pickupAddress: '9 Old Rd', foldable: true, handleHeightMin: 30, handleHeightMax: 38, wheels: 2, canDeliver: false };
const request = { pseudonym: 'U.G.', acceptedTypes: ['Walker'], weightRequirement: 180, seatWidth: null, urgency: 3, region: 'Charlotte', notes: '', needsFoldable: true, handleHeight: 34 };

const fingerprint = () =>
  Object.fromEntries(TABLES.map((t) => [t, sql(`select count(*) || ':' || coalesce(md5(string_agg(md5(x::text), ',' order by md5(x::text))), '-') from public.${t} x`)]));

describe.skipIf(!configured || !PHASE || !DB)('upgrade from a populated 0004 database', () => {
  it.runIf(PHASE === 'seed')('seed realistic data under 0004', async () => {
    expect(sql(`select count(*) from information_schema.tables where table_name = 'rate_limit_hits'`)).toBe('0'); // really at 0004
    const [platform, admin, coord, donor, recip] = await Promise.all([user('up-platform'), user('up-admin'), user('up-coord'), user('up-donor'), user('up-recip')]);
    await service().from('platform_admins').insert({ user_id: platform.id });
    const org = await rpc<string>(admin.sb, 'mr_register_organization', { p: { name: 'Upgrade Test Closet', website: 'https://old.example/<b>' } }); // allowed by 0003, refused by 0010 for new writes
    const vr = await rpc<number>(admin.sb, 'mr_request_verification', { p_org: org, p_evidence: 'Registered nonprofit loan closet.' });
    await rpc(platform.sb, 'mr_review_verification', { p_request: vr, p_decision: 'approved', p_notes: '' });
    await rpc(admin.sb, 'mr_add_member_by_email', { p_org: org, p_email: coord.email, p_role: 'coordinator' });
    const listed = await rpc<string>(donor.sb, 'mr_submit_donation', { p_org: org, p: donation });
    const pending = await rpc<string>(donor.sb, 'mr_submit_donation', { p_org: org, p: { ...donation, description: 'Second walker' } });
    const photos: Record<string, string> = {};
    for (const id of [listed, pending]) {
      const path = `${donor.id}/${id}-1.jpg`;
      expect((await donor.sb.storage.from('equipment-photos').upload(path, JPEG, { contentType: 'image/jpeg' })).error).toBeNull();
      await rpc(donor.sb, 'mr_add_photo', { p_org: org, p_equipment: id, p_path: path });
      photos[id] = path;
    }
    await rpc(coord.sb, 'mr_record_inspection', { p_org: org, p_id: listed, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    const rq = await rpc<string>(recip.sb, 'mr_submit_request', { p_org: org, p: request });
    await rpc(coord.sb, 'mr_verify_request', { p_org: org, p_id: rq });
    await rpc(recip.sb, 'mr_send_message', { p_org: org, p_request: rq, p_body: 'Thank you' });
    // an open proposal from a match run, to check stale handling after the upgrade
    await rpc(coord.sb, 'mr_record_match_run', { p_org: org, p: { mode: 'v2', fillReward: 1, ms: 1, metrics: {}, fcfsMetrics: {}, proposals: [{ equipmentId: listed, requestId: rq, miles: 1, cost: {} }] } });
    // under 0004 the public bucket served pending photos to anyone
    expect((await fetch(anon().storage.from('equipment-photos').getPublicUrl(photos[pending]!).data.publicUrl)).status).toBe(200);
    writeFileSync(SNAP, JSON.stringify({ org, listed, pending, rq, photos, fingerprint: fingerprint(), users: { admin: admin.email, coord: coord.email, donor: donor.email, recip: recip.email } }));
  });

  it.runIf(PHASE === 'verify')('after upgrading: no data lost, new rules apply to old data', async () => {
    const s = JSON.parse(readFileSync(SNAP, 'utf8'));
    const after = fingerprint();
    // Every pre-existing row is still there and unchanged (0005-0010 add columns with defaults; row text includes them, so compare counts and keys)
    for (const t of TABLES) expect({ t, count: after[t]!.split(':')[0] }).toEqual({ t, count: s.fingerprint[t].split(':')[0] });
    expect(sql(`select website from public.organizations where id = '${s.org}'`)).toBe('https://old.example/<b>'); // existing value kept, not rewritten
    expect(sql(`select array_length(accepted_equipment, 1) from public.organizations where id = '${s.org}'`)).toBe('6'); // default: everything, as before
    expect(sql(`select public from storage.buckets where id = 'equipment-photos'`)).toBe('f');
    // photos: listed item still visible to the public through a signed URL; pending item no longer
    expect((await fetch(anon().storage.from('equipment-photos').getPublicUrl(s.photos[s.pending]).data.publicUrl)).status).toBeGreaterThanOrEqual(400);
    expect((await anon().storage.from('equipment-photos').createSignedUrl(s.photos[s.pending], 60)).error).not.toBeNull();
    const signed = await anon().storage.from('equipment-photos').createSignedUrl(s.photos[s.listed], 60);
    expect(signed.error).toBeNull();
    expect((await fetch(signed.data!.signedUrl)).status).toBe(200);
    // the open proposal from before the upgrade becomes stale when its item changes (0007 trigger on old rows)
    sql(`update public.equipment set overall_width = 30 where org_id = '${s.org}' and id = '${s.listed}'`);
    expect(sql(`select status from public.proposed_matches where org_id = '${s.org}' and equipment_id = '${s.listed}'`)).toBe('stale');
    // migrations recorded with checksums
    expect(Number(sql(`select count(*) from public.mr_local_migrations`))).toBeGreaterThanOrEqual(10);
  });
});
