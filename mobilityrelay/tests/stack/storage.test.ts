/**
 * Private photo storage, exercised with real Supabase Storage requests:
 * upload → inspect → approve → public listing → reserve / withdraw / reject.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { anon, configured, rpc } from './helpers';
import { CHECKLIST, donation, request, world } from './world';

// Smallest valid JPEG (1×1)
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const BUCKET = 'equipment-photos';

describe.skipIf(!configured)('private photo storage (real Storage API)', () => {
  let w: Awaited<ReturnType<typeof world>>;
  let eq: string;
  let path: string;
  const canSign = async (sb: ReturnType<typeof anon>, p = path) => !(await sb.storage.from(BUCKET).createSignedUrl(p, 60)).error;
  const canDownload = async (sb: ReturnType<typeof anon>, p = path) => !(await sb.storage.from(BUCKET).download(p)).error;

  beforeAll(async () => {
    w = await world();
    eq = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: donation });
    path = `${w.donor.id}/${eq}-1.jpg`;
    const up = await w.donor.sb.storage.from(BUCKET).upload(path, JPEG, { contentType: 'image/jpeg' });
    expect(up.error).toBeNull();
    await rpc(w.donor.sb, 'mr_add_photo', { p_org: w.orgA, p_equipment: eq, p_path: path });
  });

  it('the public URL endpoint does not serve photos (bucket is private)', async () => {
    const pub = anon().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    expect((await fetch(pub)).status).toBeGreaterThanOrEqual(400);
  });

  it('uploads: only into your own folder, images only, at most 5 MB', async () => {
    expect((await w.donor2.sb.storage.from(BUCKET).upload(`${w.donor.id}/sneaky.jpg`, JPEG, { contentType: 'image/jpeg' })).error).not.toBeNull();
    expect((await anon().storage.from(BUCKET).upload(`anon/x.jpg`, JPEG, { contentType: 'image/jpeg' })).error).not.toBeNull();
    expect((await w.donor.sb.storage.from(BUCKET).upload(`${w.donor.id}/page.html`, Buffer.from('<script>alert(1)</script>'), { contentType: 'text/html' })).error).not.toBeNull();
    expect((await w.donor.sb.storage.from(BUCKET).upload(`${w.donor.id}/big.jpg`, Buffer.alloc(5 * 1024 * 1024 + 1, 1), { contentType: 'image/jpeg' })).error).not.toBeNull();
  });

  it('a donor cannot overwrite or delete another donor’s photo', async () => {
    expect((await w.donor2.sb.storage.from(BUCKET).upload(path, JPEG, { contentType: 'image/jpeg', upsert: true })).error).not.toBeNull();
    await w.donor2.sb.storage.from(BUCKET).remove([path]);
    expect(await canDownload(w.donor.sb)).toBe(true);
  });

  it('pending: only the donor and the receiving organization can read it', async () => {
    expect(await canSign(anon())).toBe(false);
    expect(await canSign(w.donor2.sb)).toBe(false);
    expect(await canSign(w.recip.sb)).toBe(false);
    expect(await canSign(w.adminB.sb)).toBe(false); // staff of another organization
    expect(await canSign(w.donor.sb)).toBe(true);
    expect(await canSign(w.coordA.sb)).toBe(true);
    expect(await canDownload(w.coordA.sb)).toBe(true);
  });

  let oldSignedUrl = '';
  it('approved and available at a verified organization: anyone can read it', async () => {
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    const s = await anon().storage.from(BUCKET).createSignedUrl(path, 3600);
    expect(s.error).toBeNull();
    oldSignedUrl = s.data!.signedUrl;
    expect((await fetch(oldSignedUrl)).status).toBe(200);
    expect(await canSign(w.donor2.sb)).toBe(true);
  });

  it('unavailable or withdrawn: new signed URLs are refused; an already issued URL keeps working until it expires', async () => {
    await rpc(w.coordA.sb, 'mr_set_availability', { p_org: w.orgA, p_id: eq, p_to: 'unavailable', p_reason: 'temporarily out' });
    expect(await canSign(anon())).toBe(false);
    await rpc(w.coordA.sb, 'mr_set_availability', { p_org: w.orgA, p_id: eq, p_to: 'available', p_reason: 'back' });
    expect(await canSign(anon())).toBe(true);
    // a second, approved item that is then withdrawn (withdrawal is final)
    const eq2 = await rpc<string>(w.donor.sb, 'mr_submit_donation', { p_org: w.orgA, p: { ...donation, description: 'Second walker' } });
    const p2 = `${w.donor.id}/${eq2}-1.jpg`;
    await w.donor.sb.storage.from(BUCKET).upload(p2, JPEG, { contentType: 'image/jpeg' });
    await rpc(w.donor.sb, 'mr_add_photo', { p_org: w.orgA, p_equipment: eq2, p_path: p2 });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq2, p_outcome: 'approved', p_notes: 'ok', p_checklist: CHECKLIST });
    oldSignedUrl = (await anon().storage.from(BUCKET).createSignedUrl(p2, 3600)).data!.signedUrl;
    await rpc(w.donor.sb, 'mr_withdraw_my_donation', { p_org: w.orgA, p_id: eq2, p_reason: 'sold it' });
    expect(await canSign(anon(), p2)).toBe(false);
    expect(await canSign(w.donor2.sb, p2)).toBe(false);
    expect(await canSign(w.donor.sb, p2)).toBe(true);
    // Documented limitation: a signed URL is a bearer token checked against its
    // signature and expiry only; storage does not re-check policies. Record what it does.
    const status = (await fetch(oldSignedUrl)).status;
    expect(status).toBe(200);
  });

  it('reserved for a recipient: private again', async () => {
    expect(await canSign(anon())).toBe(true);
    const rq = await rpc<string>(w.recip.sb, 'mr_submit_request', { p_org: w.orgA, p: request });
    await rpc(w.coordA.sb, 'mr_verify_request', { p_org: w.orgA, p_id: rq });
    const ho = await rpc<string>(w.coordA.sb, 'mr_approve_override', { p_org: w.orgA, p_equipment: eq, p_request: rq, p_reason: 'staging test' });
    await rpc(w.coordA.sb, 'mr_reserve_handoff', { p_org: w.orgA, p_id: ho, p_days: 3, p_note: '' });
    expect(await canSign(anon())).toBe(false);
    expect(await canSign(w.coordA.sb)).toBe(true);
    await rpc(w.coordA.sb, 'mr_cancel_handoff', { p_org: w.orgA, p_id: ho, p_reason: 'staging test' });
  });

  it('rejected after re-inspection: private', async () => {
    expect(await canSign(anon())).toBe(true);
    await rpc(w.coordA.sb, 'mr_reopen_inspection', { p_org: w.orgA, p_id: eq, p_notes: 'recheck brakes' });
    await rpc(w.coordA.sb, 'mr_record_inspection', { p_org: w.orgA, p_id: eq, p_outcome: 'rejected', p_notes: 'brakes fail', p_checklist: { ...CHECKLIST, brakes: 'fail' } });
    expect(await canSign(anon())).toBe(false);
    expect(await canSign(w.donor.sb)).toBe(true);
  });

  it('knowing the path is not enough: listing the bucket reveals nothing to others', async () => {
    const l = await anon().storage.from(BUCKET).list(w.donor.id);
    expect(l.data ?? []).toEqual([]);
    const l2 = await w.donor2.sb.storage.from(BUCKET).list(w.donor.id);
    expect(l2.data ?? []).toEqual([]);
  });

  it('a donor who loses access (account deleted) no longer has a session that can read anything', async () => {
    const token = w.donor2.token;
    await rpc(w.donor2.sb, 'mr_delete_my_account');
    const r = await fetch(`${process.env.STACK_URL}/storage/v1/object/authenticated/${BUCKET}/${path}`, { headers: { apikey: process.env.STACK_ANON_KEY!, authorization: `Bearer ${token}` } });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });
});
