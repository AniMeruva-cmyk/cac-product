'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Card, Checkbox, Field, Input } from '@/components/ui/primitives';
import { PasswordInput } from '@/components/password-input';
import { NotConfigured } from '@/components/auth-gate';
import { getClient, useSession } from '@/lib/supabase/client';
import { safeNext } from '@/lib/safe-next';

export default function SignupPage() {
  const { configured } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const [next, setNext] = useState('/account');
  useEffect(() => setNext(safeNext(new URLSearchParams(window.location.search).get('next'))), []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) errs.email = 'Enter a valid email address';
    if (password.length < 10) errs.password = 'Use at least 10 characters';
    else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) errs.password = 'Use letters and at least one number';
    if (!agree) errs.agree = 'Please accept the terms and privacy policy';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const sb = await getClient();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    if (error) setErrors({ form: /rate limit/i.test(error.message) ? 'Too many sign-up attempts. Please wait a few minutes and try again.' : error.message });
    else setSent(true);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-2xl font-bold tracking-tight">Create an account</h1>
      <p className="mt-2 text-sm text-ink-2">One account lets you donate equipment, request equipment, or coordinate for an organization. We ask only for an email address. Never enter medical details.</p>
      <Card className="mt-6 p-5">
        {!configured ? (
          <NotConfigured what="Creating accounts" />
        ) : sent ? (
          <div role="status" className="space-y-2 text-sm">
            <p className="font-bold text-ink">Check your email.</p>
            <p className="text-ink-2">We sent a confirmation link to {email}. Open it to verify your address, then sign in.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label="Email" htmlFor="su-email" error={errors.email}>
              <Input id="su-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} />
            </Field>
            <Field label="Password" htmlFor="su-pass" error={errors.password} hint="At least 10 characters, with letters and a number.">
              <PasswordInput id="su-pass" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} />
            </Field>
            <div>
              <Checkbox
                checked={agree}
                onChange={setAgree}
                label={
                  <>
                    I agree to the{' '}
                    <Link href="/terms" className="text-accent underline">terms</Link> and{' '}
                    <Link href="/privacy" className="text-accent underline">privacy policy</Link>.
                  </>
                }
              />
              {errors.agree && <p className="mt-1 text-xs font-medium text-danger" role="alert">{errors.agree}</p>}
            </div>
            {errors.form && <p className="text-sm font-medium text-danger" role="alert">{errors.form}</p>}
            <Button variant="primary" type="submit" loading={busy} className="w-full">
              Create account
            </Button>
            <p className="text-sm text-ink-2">
              Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-accent hover:underline">Sign in</Link>
            </p>
          </form>
        )}
      </Card>
    </div>
  );
}
