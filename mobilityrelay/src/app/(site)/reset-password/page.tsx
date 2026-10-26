'use client';

import { useState } from 'react';
import { Button, Field, Input } from '@/components/ui/primitives';
import { NotConfigured } from '@/components/auth-gate';
import { AuthShell } from '@/components/auth-shell';
import { getClient, useSession } from '@/lib/supabase/client';
import { useT } from '@/lib/i18n';

export default function ResetPasswordPage() {
  const t = useT();
  const { configured } = useSession();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return setErr(true);
    setErr(false);
    const sb = await getClient();
    if (!sb) return;
    setBusy(true);
    await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/update-password` });
    setBusy(false);
    // Same message whether or not the address exists (prevents account enumeration).
    setDone(true);
  };
  return (
    <AuthShell title={t('reset.title')} lead={t('reset.lead')}>
      {!configured ? (
        <NotConfigured />
      ) : done ? (
        <p role="status" className="text-lg text-ink">{t('reset.done')}</p>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Field label={t('reset.email')} htmlFor="rp-email" error={err ? t('reset.err.email') : undefined}>
            <Input id="rp-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Button variant="primary" size="lg" type="submit" loading={busy} className="w-full">
            {t('reset.submit')}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
