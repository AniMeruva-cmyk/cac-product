'use client';

import { useState } from 'react';
import { Button, Card, Field, Input } from '@/components/ui/primitives';
import { NotConfigured } from '@/components/auth-gate';
import { getClient, useSession } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const { configured } = useSession();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = await getClient();
    if (!sb || !email.trim()) return;
    setBusy(true);
    await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/update-password` });
    setBusy(false);
    // Same message whether or not the address exists (prevents account enumeration).
    setDone(true);
  };
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-2xl font-bold tracking-tight">Reset your password</h1>
      <Card className="mt-6 p-5">
        {!configured ? (
          <NotConfigured what="Password reset" />
        ) : done ? (
          <p role="status" className="text-sm text-ink">If an account exists for that address, a reset link is on its way.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label="Email" htmlFor="rp-email">
              <Input id="rp-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Button variant="primary" type="submit" loading={busy} className="w-full">
              Send reset link
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
