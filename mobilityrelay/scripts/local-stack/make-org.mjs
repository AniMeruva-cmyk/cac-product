// Test helper: a verified organization on the LOCAL stack, created through the
// real APIs (admin with two-step verification, platform-admin approval).
// Prints shell assignments for the org and its generated, local-only test admin.
import { createClient } from '@supabase/supabase-js';
import { createHmac, randomUUID } from 'node:crypto';
const { STACK_URL: url, STACK_ANON_KEY: anon, STACK_SERVICE_KEY: svc } = process.env;
const o = { auth: { persistSession: false } };
const id = randomUUID().slice(0, 6);
const totp = (b32) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const c of b32) bits += A.indexOf(c).toString(2).padStart(5, '0'); const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))); const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac('sha1', key).update(ctr).digest(); const off = h[h.length - 1] & 0xf; return String((h.readUInt32BE(off) & 0x7fffffff) % 1e6).padStart(6, '0'); };
async function account(who) {
  const email = `${who}-${id}@mobilityrelay.test`;
  const admin = createClient(url, svc, o);
  const { data } = await admin.auth.admin.createUser({ email, password: `Org-${id}-pass1`, email_confirm: true });
  const c = createClient(url, anon, o);
  await c.auth.signInWithPassword({ email, password: `Org-${id}-pass1` });
  const e = await c.auth.mfa.enroll({ factorType: 'totp' });
  await c.auth.mfa.challengeAndVerify({ factorId: e.data.id, code: totp(e.data.totp.secret) });
  return { c, id: data.user.id };
}
const [plat, adm] = await Promise.all([account('plat'), account('orgadmin')]);
await createClient(url, svc, o).from('platform_admins').insert({ user_id: plat.id });
const name = `Hosted Test Closet ${id}`;
const { data: org, error } = await adm.c.rpc('mr_register_organization', { p: { name, serviceRegions: ['Charlotte'] } });
if (error) throw error;
const { data: vr } = await adm.c.rpc('mr_request_verification', { p_org: org, p_evidence: 'Local stack test organization.' });
const r = await plat.c.rpc('mr_review_verification', { p_request: vr, p_decision: 'approved', p_notes: '' });
if (r.error) throw r.error;
console.log(`HOSTED_ORG_ID=${org}\nHOSTED_ORG_NAME='${name}'\nHOSTED_ORG_ADMIN_EMAIL=orgadmin-${id}@mobilityrelay.test\nHOSTED_ORG_ADMIN_PASSWORD=Org-${id}-pass1`);
