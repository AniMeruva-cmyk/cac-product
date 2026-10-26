'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Card, Field, Input } from '@/components/ui/primitives';
import { PasswordInput } from '@/components/password-input';
import { NotConfigured } from '@/components/auth-gate';
import { getClient, useSession } from '@/lib/supabase/client';
import { safeNext } from '@/lib/safe-next';

export default function LoginPage() {
  const { configured, session } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [next, setNext] = useState('/account');
  const [linkSent, setLinkSent] = useState(false);
  const sendLink = async () => {
    const sb = await getClient();
    if (!sb || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErr('Enter your email address first, then press “Email me a sign-in link”.');
      return;
    }
    setBusy(true);
    setErr(null);
    // shouldCreateUser: false — a sign-in link never creates an account silently.
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    // Same message whether or not the address has an account (no account enumeration).
    if (error && !/not found|signups not allowed/i.test(error.message)) setErr('We could not send the link right now. Please try again in a few minutes.');
    else setLinkSent(true);
  };
  useEffect(() => setNext(safeNext(new URLSearchParams(window.location.search).get('next'))), []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = await getClient();
    if (!sb) return;
    setBusy(true);
    setErr(null);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setErr(/confirm/i.test(error.message) ? 'Please confirm your email address first. Check your inbox for the confirmation link.' : 'Sign-in failed. Check your email and password.');
    else window.location.href = next;
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
      <p className="mt-2 text-base text-ink-2">For donors, people requesting equipment, and organization coordinators.</p>
      <Card className="mt-6 p-5">
        {!configured ? (
          <NotConfigured what="Signing in" />
        ) : session ? (
          <div className="space-y-3 text-sm">
            <p>You are signed in as {session.user.email}.</p>
            <Link href={next} className="inline-flex h-10 items-center rounded bg-accent px-4 font-medium text-accent-ink">
              Continue
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label="Email" htmlFor="li-email">
              <Input id="li-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Password" htmlFor="li-pass">
              <PasswordInput id="li-pass" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            {err && (
              <p className="text-sm font-medium text-danger" role="alert">
                {err}
              </p>
            )}
            <Button variant="primary" size="lg" type="submit" loading={busy} className="w-full">
              Sign in
            </Button>
            <div className="border-t border-line pt-4">
              <p className="text-base text-ink-2">Prefer not to type a password?</p>
              <Button className="mt-2 w-full" onClick={sendLink} disabled={busy}>
                Email me a sign-in link
              </Button>
              {linkSent && (
                <p role="status" className="mt-2 text-base text-ink">
                  If an account uses that address, a sign-in link is on its way. Open it on this device. It works once and expires after a short time.
                </p>
              )}
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-base">
              <Link href="/reset-password" className="text-accent hover:underline">
                Forgot password?
              </Link>
              <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-accent hover:underline">
                Create an account
              </Link>
            </div>
          </form>
        )}
      </Card>
      <p className="mt-4 text-sm text-ink-3">
        Just evaluating?{' '}
        <Link href="/demo" className="font-medium text-accent hover:underline">
          Explore the interactive demo
        </Link>{' '}
        with fictional data; it never asks for personal information.
      </p>
    </div>
  );
}
