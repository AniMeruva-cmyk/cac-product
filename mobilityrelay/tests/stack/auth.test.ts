/** Real Supabase Auth journeys over HTTP. */
import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { MAIL, PASSWORD, anon, configured, email, followVerify, rpc, service, user, verifyLink, waitMail, withToken } from './helpers';

describe.skipIf(!configured)('authentication (real Auth server)', () => {
  it('signup sends a confirmation email; sign-in is refused until the link is followed', async () => {
    const e = email('signup');
    const c = anon();
    const t0 = Date.now();
    const s = await c.auth.signUp({ email: e, password: PASSWORD, options: { emailRedirectTo: 'http://localhost:3311/account' } });
    expect(s.error).toBeNull();
    expect(s.data.session).toBeNull(); // no session before confirmation
    const before = await c.auth.signInWithPassword({ email: e, password: PASSWORD });
    expect(before.error?.message).toMatch(/not confirmed/i);
    if (!MAIL) return;
    const mail = await waitMail(e, t0);
    const v = await followVerify(verifyLink(mail));
    expect(v.access_token).toBeTruthy();
    expect(v.location).toContain('http://localhost:3311/account');
    const after = await c.auth.signInWithPassword({ email: e, password: PASSWORD });
    expect(after.error).toBeNull();
  });

  it('an unknown account and a wrong password get the same message (no enumeration)', async () => {
    const u = await user('enum');
    const a = await anon().auth.signInWithPassword({ email: u.email, password: 'wrong-password-123' });
    const b = await anon().auth.signInWithPassword({ email: email('nobody'), password: 'wrong-password-123' });
    expect(a.error?.message).toBe(b.error?.message);
  });

  it('sign-out revokes the refresh token', async () => {
    const u = await user('logout');
    const { data } = await u.sb.auth.getSession();
    const refresh = data.session!.refresh_token;
    await u.sb.auth.signOut();
    const r = await anon().auth.refreshSession({ refresh_token: refresh });
    expect(r.error).not.toBeNull();
  });

  it('refresh tokens rotate; reusing an old one is refused', async () => {
    const u = await user('rotate');
    const first = (await u.sb.auth.getSession()).data.session!.refresh_token;
    const r1 = await anon().auth.refreshSession({ refresh_token: first });
    expect(r1.error).toBeNull();
    const r2 = await anon().auth.refreshSession({ refresh_token: r1.data.session!.refresh_token });
    expect(r2.error).toBeNull();
    // the first token is now two generations old: outside the reuse interval it must fail
    await new Promise((r) => setTimeout(r, 11000));
    const reuse = await anon().auth.refreshSession({ refresh_token: first });
    expect(reuse.error).not.toBeNull();
  }, 30000);

  it.skipIf(!MAIL)('password reset: email link signs in, new password works, old one does not', async () => {
    const u = await user('reset');
    const t0 = Date.now();
    const c = anon();
    expect((await c.auth.resetPasswordForEmail(u.email, { redirectTo: 'http://localhost:3311/update-password' })).error).toBeNull();
    const v = await followVerify(verifyLink(await waitMail(u.email, t0)));
    expect(v.location).toContain('/update-password');
    const s = await c.auth.setSession({ access_token: v.access_token!, refresh_token: v.refresh_token! });
    expect(s.error).toBeNull();
    const NEW = PASSWORD + 'x2';
    expect((await c.auth.updateUser({ password: NEW })).error).toBeNull();
    expect((await anon().auth.signInWithPassword({ email: u.email, password: PASSWORD })).error).not.toBeNull();
    expect((await anon().auth.signInWithPassword({ email: u.email, password: NEW })).error).toBeNull();
  });

  it.skipIf(!MAIL)('a reset link works once only', async () => {
    const u = await user('reset-once');
    const t0 = Date.now();
    await anon().auth.resetPasswordForEmail(u.email);
    const link = verifyLink(await waitMail(u.email, t0));
    expect((await followVerify(link)).access_token).toBeTruthy();
    const again = await followVerify(link);
    expect(again.access_token).toBeUndefined();
  });

  it.skipIf(!MAIL)('email sign-in link (magic link) signs in an existing account', async () => {
    const u = await user('magic');
    const t0 = Date.now();
    expect((await anon().auth.signInWithOtp({ email: u.email, options: { shouldCreateUser: false } })).error).toBeNull();
    const v = await followVerify(verifyLink(await waitMail(u.email, t0)));
    expect(v.access_token).toBeTruthy();
  });

  it('a password reset request for an unknown email does not reveal that it is unknown', async () => {
    const r = await anon().auth.resetPasswordForEmail(email('ghost'));
    expect(r.error).toBeNull();
  });

  it('the database rejects expired and forged access tokens', async () => {
    const secret = process.env.STACK_JWT_SECRET;
    const u = await user('jwt');
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forge = (p: object, key: string) => { const h = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(p)}`; return `${h}.${createHmac('sha256', key).update(h).digest('base64url')}`; };
    const now = Math.floor(Date.now() / 1000);
    const forged = forge({ sub: u.id, role: 'authenticated', aud: 'authenticated', exp: now + 600 }, 'not-the-real-secret');
    expect((await withToken(forged).rpc('mr_my_donations')).error).not.toBeNull();
    if (secret) {
      const expired = forge({ sub: u.id, role: 'authenticated', aud: 'authenticated', exp: now - 120 }, secret) // beyond PostgREST's 30 s clock-skew allowance;
      const r = await withToken(expired).rpc('mr_my_donations');
      expect(r.error?.message).toMatch(/expired/i);
    }
  });

  it('account deletion removes the sign-in and the profile', async () => {
    const u = await user('delete');
    await rpc(u.sb, 'mr_delete_my_account');
    expect((await anon().auth.signInWithPassword({ email: u.email, password: PASSWORD })).error).not.toBeNull();
    const { data } = await service().from('profiles').select('id').eq('id', u.id);
    expect(data).toEqual([]);
  });
});
