'use client';

import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Card, CardHeader, Checkbox, Field, Input, PageHeader, Select } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { rpc } from '@/lib/supabase/client';
import { REGION_NAMES } from '@/lib/engine/geo';

export default function SettingsPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { label: 'Profile & settings' }]} />
      <PageHeader title="Profile & settings" />
      <AuthGate title="Settings">{({ sb, session }) => <Settings sb={sb} uid={session.user.id} email={session.user.email ?? ''} />}</AuthGate>
    </>
  );
}

function Settings({ sb, uid, email }: { sb: SupabaseClient; uid: string; email: string }) {
  const toast = useToast();
  const [p, setP] = useState({ displayName: '', homeRegion: '', notifyInApp: true, notifyEmail: false });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const [mfa, setMfa] = useState<{ qr?: string; factorId?: string; code: string; enrolled: boolean }>({ code: '', enrolled: false });
  useEffect(() => {
    sb.from('profiles').select('*').eq('id', uid).maybeSingle().then(({ data }) => {
      if (data) setP({ displayName: data.display_name ?? '', homeRegion: data.home_region ?? '', notifyInApp: data.notify_in_app, notifyEmail: data.notify_email });
    });
    sb.auth.mfa.listFactors().then(({ data }) => setMfa((m) => ({ ...m, enrolled: !!data?.totp?.some((f) => f.status === 'verified') })));
  }, [sb, uid]);
  return (
    <div className="space-y-5">
      <Card aria-labelledby="prof-h">
        <CardHeader id="prof-h" title="Profile" description={`Email: ${email}. Your email is never shown to other users.`} />
        <form
          className="grid gap-4 p-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await rpc(sb, 'mr_update_profile', { p });
              toast.success('Profile saved.');
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Could not save');
            }
            setBusy(false);
          }}
        >
          <Field label="Display name" htmlFor="pf-name" optional hint="Shown only to organizations you work with. Initials are fine.">
            <Input id="pf-name" value={p.displayName} maxLength={60} onChange={(e) => setP({ ...p, displayName: e.target.value })} />
          </Field>
          <Field label="Home area" htmlFor="pf-region" optional hint="Used to sort nearby equipment.">
            <Select id="pf-region" value={p.homeRegion} onChange={(e) => setP({ ...p, homeRegion: e.target.value })}>
              <option value="">Not set</option>
              {REGION_NAMES.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="mb-1 text-sm font-medium">Communication preferences</legend>
            <Checkbox label="In-app notifications" checked={p.notifyInApp} onChange={(v) => setP({ ...p, notifyInApp: v })} />
            <Checkbox label="Email notifications" description="Sent only when the organization’s deployment has an email provider configured." checked={p.notifyEmail} onChange={(v) => setP({ ...p, notifyEmail: v })} />
          </fieldset>
          <div className="sm:col-span-2"><Button variant="primary" type="submit" loading={busy}>Save</Button></div>
        </form>
      </Card>

      <Card aria-labelledby="mfa-h">
        <CardHeader id="mfa-h" title="Two-step verification (recommended for coordinators)" description="Use an authenticator app to protect your account." />
        <div className="space-y-3 p-4 text-sm">
          {mfa.enrolled ? (
            <p className="font-medium text-accent">Two-step verification is on.</p>
          ) : !mfa.qr ? (
            <Button onClick={async () => {
              const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp' });
              if (error) return toast.error(error.message);
              setMfa((m) => ({ ...m, qr: data.totp.qr_code, factorId: data.id }));
            }}>Set up an authenticator app</Button>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mfa.qr} alt="QR code to scan with your authenticator app" className="h-40 w-40 rounded border border-line bg-white p-2" />
              <Field label="6-digit code from the app" htmlFor="mfa-code">
                <Input id="mfa-code" inputMode="numeric" maxLength={6} value={mfa.code} onChange={(e) => setMfa({ ...mfa, code: e.target.value })} className="max-w-[160px]" />
              </Field>
              <Button variant="primary" onClick={async () => {
                const ch = await sb.auth.mfa.challenge({ factorId: mfa.factorId! });
                if (ch.error) return toast.error(ch.error.message);
                const v = await sb.auth.mfa.verify({ factorId: mfa.factorId!, challengeId: ch.data.id, code: mfa.code });
                if (v.error) return toast.error('That code did not work. Try the newest code.');
                setMfa({ code: '', enrolled: true });
                toast.success('Two-step verification enabled.');
              }}>Verify and turn on</Button>
            </>
          )}
        </div>
      </Card>

      <Card aria-labelledby="del-h">
        <CardHeader id="del-h" title="Delete account" description="Cancels your open requests, withdraws donations not yet approved, removes your profile, saved listings and notifications, and deletes your sign-in. Organizations keep anonymous records of completed handoffs for their audit trail." />
        <div className="p-4"><Button variant="danger" onClick={() => setDel(true)}>Delete my account</Button></div>
      </Card>
      <ConfirmDialog
        open={del}
        onOpenChange={setDel}
        title="Delete your account permanently?"
        description="This cannot be undone."
        confirmLabel="Delete account"
        tone="danger"
        requireReason
        reasonLabel='Type "delete" to confirm'
        onConfirm={async (r) => {
          if (r.toLowerCase() !== 'delete') {
            toast.error('Type delete to confirm.');
            return false;
          }
          try {
            await rpc(sb, 'mr_delete_my_account');
            await sb.auth.signOut();
            // Full page load on purpose: clears every in-memory Supabase session and cache after sign-out.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign('/');
            return true;
          } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Could not delete');
            return false;
          }
        }}
      />
    </div>
  );
}
