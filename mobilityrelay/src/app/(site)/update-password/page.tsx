'use client';

import { PasswordInput } from '@/components/password-input';
import { useState } from 'react';
import { Button, Card, Field } from '@/components/ui/primitives';
import { AuthGate } from '@/components/auth-gate';

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Choose a new password</h1>
      <AuthGate title="Changing your password">
        {({ sb }) => (
          <Card className="p-5">
            <form
              className="space-y-4"
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                if (password.length < 10 || !/[0-9]/.test(password)) return setMsg({ ok: false, text: 'Use at least 10 characters including a number.' });
                setBusy(true);
                const { error } = await sb.auth.updateUser({ password });
                setBusy(false);
                setMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'Password updated.' });
              }}
            >
              <Field label="New password" htmlFor="up-pass" error={msg && !msg.ok ? msg.text : undefined}>
                <PasswordInput id="up-pass" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              {msg?.ok && <p role="status" className="text-sm font-medium text-accent">{msg.text}</p>}
              <Button variant="primary" type="submit" loading={busy} className="w-full">Update password</Button>
            </form>
          </Card>
        )}
      </AuthGate>
    </div>
  );
}
