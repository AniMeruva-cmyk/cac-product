/** Two-step verification with the real Auth server and the database's aal checks (migration 0010). */
import { describe, expect, it } from 'vitest';
import { PASSWORD, anon, configured, enrollMfa, rpc, totp, user } from './helpers';

describe.skipIf(!configured)('two-step verification (real Auth + database)', () => {
  it('an organization admin signed in with a password only (aal1) cannot change staff; after verifying a code (aal2) they can', async () => {
    const admin = await user('mfa-admin');
    const org = await rpc<string>(admin.sb, 'mr_register_organization', { p: { name: 'MFA Stack Org' } });
    const r1 = await admin.sb.rpc('mr_add_member_by_email', { p_org: org, p_email: 'someone@mobilityrelay.test', p_role: 'coordinator' });
    expect(r1.error?.message).toMatch(/Two-step verification is required/);
    expect(r1.error?.hint).toBe('mfa_required');
    const { secret, factorId } = await enrollMfa(admin.sb);
    expect((await admin.sb.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel).toBe('aal2');
    expect((await admin.sb.rpc('mr_add_member_by_email', { p_org: org, p_email: 'someone@mobilityrelay.test', p_role: 'coordinator' })).error).toBeNull();

    // A new password sign-in starts at aal1 again and must step up.
    const fresh = anon();
    await fresh.auth.signInWithPassword({ email: admin.email, password: PASSWORD });
    const aal = (await fresh.auth.mfa.getAuthenticatorAssuranceLevel()).data!;
    expect(aal).toMatchObject({ currentLevel: 'aal1', nextLevel: 'aal2' });
    expect((await fresh.rpc('mr_add_member_by_email', { p_org: org, p_email: 'x@mobilityrelay.test', p_role: 'coordinator' })).error).not.toBeNull();
    expect((await fresh.auth.mfa.challengeAndVerify({ factorId, code: '000000' === totp(secret) ? '111111' : '000000' })).error).not.toBeNull(); // wrong code
    expect((await fresh.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) })).error).toBeNull();
    expect((await fresh.rpc('mr_add_member_by_email', { p_org: org, p_email: 'x@mobilityrelay.test', p_role: 'coordinator' })).error).toBeNull();
  });

  it('a forged "aal2" claim is useless without the signing key', async () => {
    const u = await user('mfa-forge');
    const [h, p] = u.token.split('.');
    const claims = JSON.parse(Buffer.from(p!, 'base64url').toString());
    const forged = `${h}.${Buffer.from(JSON.stringify({ ...claims, aal: 'aal2' })).toString('base64url')}.${u.token.split('.')[2]}`;
    const r = await fetch(`${process.env.STACK_URL}/rest/v1/rpc/mr_my_donations`, { method: 'POST', headers: { apikey: process.env.STACK_ANON_KEY!, authorization: `Bearer ${forged}`, 'content-type': 'application/json' }, body: '{}' });
    expect(r.status).toBe(401);
  });

  it('removing an authenticator requires a verified (aal2) session', async () => {
    const u = await user('mfa-remove');
    const { factorId, secret } = await enrollMfa(u.sb);
    const s = anon();
    await s.auth.signInWithPassword({ email: u.email, password: PASSWORD });
    expect((await s.auth.mfa.unenroll({ factorId })).error).not.toBeNull(); // aal1 cannot remove it
    await s.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) });
    expect((await s.auth.mfa.unenroll({ factorId })).error).toBeNull();
  });
});
