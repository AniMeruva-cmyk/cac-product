'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Card, Field, Input } from '@/components/ui/primitives';
import { getSupabaseConfig } from '@/lib/supabase/config';

/**
 * Coordinator sign-in for a hosted Organization Workspace.
 * There is no public sign-up: organization administrators add coordinators.
 * Judges and visitors use the demo, which needs no account.
 */
export default function LoginPage() {
  const cfg = getSupabaseConfig();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState<string | null>(null);

  useEffect(() => {
    if (!cfg) return;
    import('@/lib/data/supabase-store').then(async ({ getSupabaseClient }) => {
      const { data } = await getSupabaseClient(cfg).auth.getSession();
      if (data.session) setSignedIn(data.session.user.email ?? 'coordinator');
    });
  }, [cfg]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    setBusy(true);
    setErr(null);
    const { getSupabaseClient } = await import('@/lib/data/supabase-store');
    const { error } = await getSupabaseClient(cfg).auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setErr('Sign-in failed. Check your email and password, or ask your organization administrator.');
    else window.location.href = '/dashboard';
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-2xl font-bold tracking-tight">Coordinator sign in</h1>
      <p className="mt-2 text-sm text-ink-2">For staff of an organization with a hosted MobilityRelay workspace. Accounts are created by an organization administrator; there is no public sign-up.</p>
      <Card className="mt-6 p-5">
        {!cfg ? (
          <div className="space-y-3 text-sm text-ink-2">
            <p className="font-medium text-ink">No hosted workspace is configured for this deployment.</p>
            <p>This deployment runs in Demo Mode: a fictional organization with synthetic data stored in your browser. No account or personal information is needed.</p>
            <Link href="/dashboard" className="inline-flex h-10 items-center rounded bg-accent px-4 font-medium text-accent-ink hover:bg-accent/90">
              Open the demo
            </Link>
          </div>
        ) : signedIn ? (
          <div className="space-y-3 text-sm">
            <p>Signed in as {signedIn}.</p>
            <Link href="/dashboard" className="inline-flex h-10 items-center rounded bg-accent px-4 font-medium text-accent-ink">
              Go to dashboard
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
          </form>
        )}
      </Card>
      <p className="mt-4 text-[13px] text-ink-3">
        Just evaluating? <Link href="/dashboard" className="font-medium text-accent hover:underline">Explore the demo</Link> instead; it never asks for personal information.
      </p>
    </div>
  );
}
