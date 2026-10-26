'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Field, Input } from '@/components/ui/primitives';
import { PasswordInput } from '@/components/password-input';
import { NotConfigured } from '@/components/auth-gate';
import { AuthShell } from '@/components/auth-shell';
import { ErrorSummary } from '@/components/error-summary';
import { getClient, useSession } from '@/lib/supabase/client';
import { safeNext } from '@/lib/safe-next';
import { useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

type Errs = Partial<Record<'email' | 'password' | 'agree' | 'form', MessageKey>>;

export default function SignupPage() {
  const t = useT();
  const tf = useTf();
  const { configured } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errs>({});
  const [sent, setSent] = useState(false);
  const [next, setNext] = useState('/account');
  const sentRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => setNext(safeNext(new URLSearchParams(window.location.search).get('next'))), []);
  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Errs = {};
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) errs.email = 'signup.err.email';
    if (password.length < 10) errs.password = 'signup.err.short';
    else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) errs.password = 'signup.err.mix';
    if (!agree) errs.agree = 'signup.err.agree';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const sb = await getClient();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    if (error) setErrors({ form: /rate limit/i.test(error.message) ? 'signup.err.rate' : 'signup.err.generic' });
    else setSent(true);
  };

  const ids = { email: 'su-email', password: 'su-pass', agree: 'su-agree' } as const;
  const fieldErrors: Record<string, string> = {};
  for (const k of ['email', 'password', 'agree'] as const) if (errors[k]) fieldErrors[ids[k]] = t(errors[k]!);

  return (
    <AuthShell title={t('signup.title')} lead={t('signup.lead')}>
      {!configured ? (
        <NotConfigured />
      ) : sent ? (
        <div role="status">
          <h2 ref={sentRef} tabIndex={-1} className="text-2xl font-bold text-ink">{t('signup.sent.title')}</h2>
          <p className="mt-2 text-lg text-ink-2">{tf('signup.sent.body', { email })}</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <ErrorSummary errors={fieldErrors} />
          <Field label={t('signup.email')} htmlFor="su-email" error={errors.email && t(errors.email)}>
            <Input id="su-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label={t('signup.password')} htmlFor="su-pass" error={errors.password && t(errors.password)} hint={t('signup.password.hint')}>
            <PasswordInput id="su-pass" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <div>
            <Checkbox
              id="su-agree"
              checked={agree}
              onChange={setAgree}
              label={
                <>
                  {t('signup.agree.pre')} <Link href="/terms" className="link">{t('signup.agree.terms')}</Link> {t('signup.agree.and')}{' '}
                  <Link href="/privacy" className="link">{t('signup.agree.privacy')}</Link>.
                </>
              }
            />
            {errors.agree && <p id="su-agree-error" className="mt-1 text-base font-bold text-danger">{t(errors.agree)}</p>}
          </div>
          {errors.form && <p className="border-l-4 border-danger pl-3 text-base font-bold text-danger" role="alert">{t(errors.form)}</p>}
          <Button variant="primary" size="lg" type="submit" loading={busy} className="w-full">
            {t('signup.submit')}
          </Button>
          <p className="text-lg text-ink-2">
            {t('signup.have')} <Link href={`/login?next=${encodeURIComponent(next)}`} className="link">{t('signup.signin')}</Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
