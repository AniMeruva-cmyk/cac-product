'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Field, Input } from '@/components/ui/primitives';
import { PasswordInput } from '@/components/password-input';
import { NotConfigured } from '@/components/auth-gate';
import { AuthShell } from '@/components/auth-shell';
import { CodeForm } from '@/components/account/mfa';
import { getClient, useSession } from '@/lib/supabase/client';
import { safeNext } from '@/lib/safe-next';
import { useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

export default function LoginPage() {
  const t = useT();
  const tf = useTf();
  const { configured, session } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<MessageKey | null>(null);
  const [next, setNext] = useState('/account');
  const [linkSent, setLinkSent] = useState(false);
  /** Set when the account has two-step verification: the code step comes before redirecting. */
  const [mfaFactor, setMfaFactor] = useState<string | null>(null);
  useEffect(() => setNext(safeNext(new URLSearchParams(window.location.search).get('next'))), []);

  const sendLink = async () => {
    const sb = await getClient();
    if (!sb || !/^\S+@\S+\.\S+$/.test(email.trim())) return setErr('login.link.needEmail');
    setBusy(true);
    setErr(null);
    // shouldCreateUser: false: a sign-in link never creates an account silently.
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    // Same message whether or not the address has an account (no account enumeration).
    if (error && !/not found|signups not allowed/i.test(error.message)) setErr('login.link.error');
    else setLinkSent(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = await getClient();
    if (!sb) return;
    setBusy(true);
    setErr(null);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      return setErr(/confirm/i.test(error.message) ? 'login.err.confirm' : 'login.err.failed');
    }
    const { data: lvl } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (lvl?.nextLevel === 'aal2' && lvl.currentLevel !== 'aal2') {
      const { data: f } = await sb.auth.mfa.listFactors();
      const factor = f?.totp?.find((x) => x.status === 'verified');
      setBusy(false);
      if (factor) return setMfaFactor(factor.id);
    }
    window.location.assign(next);
  };

  return (
    <AuthShell
      title={t('login.title')}
      lead={t('login.lead')}
      footer={
        <p>
          {t('login.demo.pre')}{' '}
          <Link href="/demo" className="link">{t('login.demo.link')}</Link>{' '}
          {t('login.demo.post')}
        </p>
      }
    >
      {!configured ? (
        <NotConfigured />
      ) : mfaFactor ? (
        <MfaStep factorId={mfaFactor} next={next} />
      ) : session ? (
        <div className="space-y-4">
          <p className="text-lg">{tf('login.signedIn', { email: session.user.email ?? '' })}</p>
          <Link href={next} className="btn-primary">{t('login.continue')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Field label={t('login.email')} htmlFor="li-email">
            <Input id="li-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label={t('login.password')} htmlFor="li-pass">
            <PasswordInput id="li-pass" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          {err && (
            <p className="border-l-4 border-danger pl-3 text-base font-bold text-danger" role="alert">
              {t(err)}
            </p>
          )}
          <Button variant="primary" size="lg" type="submit" loading={busy} className="w-full">
            {t('login.submit')}
          </Button>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-2 text-lg">
            <Link href="/reset-password" className="link inline-flex min-h-12 items-center">{t('login.forgot')}</Link>
            <Link href={`/signup?next=${encodeURIComponent(next)}`} className="link inline-flex min-h-12 items-center">{t('login.create')}</Link>
          </div>
          <div className="border-t border-line pt-5">
            <p className="text-base text-ink-2">{t('login.link.prompt')}</p>
            <Button size="lg" className="mt-2 w-full" onClick={sendLink} disabled={busy}>
              {t('login.link.button')}
            </Button>
            {linkSent && (
              <p role="status" className="mt-3 text-base text-ink">
                {t('login.link.sent')}
              </p>
            )}
          </div>
        </form>
      )}
    </AuthShell>
  );
}

function MfaStep({ factorId, next }: { factorId: string; next: string }) {
  const t = useT();
  const [sb, setSb] = useState<Awaited<ReturnType<typeof getClient>>>(null);
  useEffect(() => {
    getClient().then(setSb);
  }, []);
  if (!sb) return null;
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">{t('login.mfa.title')}</h2>
      <p className="text-lg">{t('login.mfa.lead')}</p>
      <CodeForm sb={sb} factorId={factorId} submitLabel={t('login.mfa.submit')} onDone={() => window.location.assign(next)} />
    </div>
  );
}
