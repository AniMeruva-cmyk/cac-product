'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Card, Field, Input } from '@/components/ui/primitives';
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
      <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
      <p className="mt-2 text-sm text-ink-2">For donors, people requesting equipment, and organization coordinators.</p>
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
              <Input id="li-pass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            {err && (
              <p className="text-sm font-medium text-danger" role="alert">
                {err}
              </p>
            )}
            <Button variant="primary" type="submit" loading={busy} className="w-full">
              Sign in
            </Button>
            <div className="flex justify-between text-[13px]">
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
      <p className="mt-4 text-[13px] text-ink-3">
        Just evaluating?{' '}
        <Link href="/demo" className="font-medium text-accent hover:underline">
          Explore the interactive demo
        </Link>{' '}
        with fictional data; it never asks for personal information.
      </p>
    </div>
  );
}
