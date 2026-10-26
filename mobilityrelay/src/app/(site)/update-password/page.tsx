'use client';

import { useState } from 'react';
import { PasswordInput } from '@/components/password-input';
import { Button, Field } from '@/components/ui/primitives';
import { AuthGate } from '@/components/auth-gate';
import { AuthShell } from '@/components/auth-shell';
import { useT } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

export default function UpdatePasswordPage() {
  const t = useT();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; key: MessageKey } | null>(null);
  return (
    <AuthShell title={t('update.title')}>
      <AuthGate>
        {({ sb }) => (
          <form
            className="space-y-5"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (password.length < 10 || !/[0-9]/.test(password)) return setMsg({ ok: false, key: 'update.err.weak' });
              setBusy(true);
              const { error } = await sb.auth.updateUser({ password });
              setBusy(false);
              setMsg(error ? { ok: false, key: 'update.err.generic' } : { ok: true, key: 'update.done' });
            }}
          >
            <Field label={t('update.label')} htmlFor="up-pass" error={msg && !msg.ok ? t(msg.key) : undefined} hint={t('signup.password.hint')}>
              <PasswordInput id="up-pass" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {msg?.ok && <p role="status" className="text-lg font-bold text-accent">{t(msg.key)}</p>}
            <Button variant="primary" size="lg" type="submit" loading={busy} className="w-full">{t('update.submit')}</Button>
          </form>
        )}
      </AuthGate>
    </AuthShell>
  );
}
