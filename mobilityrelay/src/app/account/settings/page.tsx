'use client';

import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Card, CardHeader, Checkbox, Field, Input, PageHeader, Select } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { MfaCard } from '@/components/account/mfa';
import { rpc } from '@/lib/supabase/client';
import { REGION_NAMES } from '@/lib/engine/geo';
import { useT, useTf } from '@/lib/i18n';

export default function SettingsPage() {
  const t = useT();
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: t('acct.nav') }, { label: t('set.title') }]} />
      <PageHeader title={t('set.title')} />
      <AuthGate title={t('set.title')}>{({ sb, session }) => <Settings sb={sb} uid={session.user.id} email={session.user.email ?? ''} />}</AuthGate>
    </>
  );
}

function Settings({ sb, uid, email }: { sb: SupabaseClient; uid: string; email: string }) {
  const t = useT();
  const tf = useTf();
  const toast = useToast();
  const [p, setP] = useState({ displayName: '', homeRegion: '', notifyInApp: true, notifyEmail: false });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  useEffect(() => {
    sb.from('profiles').select('*').eq('id', uid).maybeSingle().then(({ data }) => {
      if (data) setP({ displayName: data.display_name ?? '', homeRegion: data.home_region ?? '', notifyInApp: data.notify_in_app, notifyEmail: data.notify_email });
    });
  }, [sb, uid]);
  return (
    <div className="space-y-5">
      <Card aria-labelledby="prof-h">
        <CardHeader id="prof-h" title={t('set.profile')} description={tf('set.profile.desc', { email })} />
        <form
          className="grid gap-4 p-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await rpc(sb, 'mr_update_profile', { p });
              toast.success(t('set.saved'));
            } catch {
              toast.error(t('set.saveError'));
            }
            setBusy(false);
          }}
        >
          <Field label={t('set.name')} htmlFor="pf-name" optional hint={t('set.name.hint')}>
            <Input id="pf-name" value={p.displayName} maxLength={60} onChange={(e) => setP({ ...p, displayName: e.target.value })} />
          </Field>
          <Field label={t('set.area')} htmlFor="pf-region" optional hint={t('set.area.hint')}>
            <Select id="pf-region" value={p.homeRegion} onChange={(e) => setP({ ...p, homeRegion: e.target.value })}>
              <option value="">{t('set.notSet')}</option>
              {REGION_NAMES.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="mb-1 text-base font-bold">{t('set.prefs')}</legend>
            <Checkbox label={t('set.inApp')} checked={p.notifyInApp} onChange={(v) => setP({ ...p, notifyInApp: v })} />
            <Checkbox label={t('set.email')} description={t('set.email.desc')} checked={p.notifyEmail} onChange={(v) => setP({ ...p, notifyEmail: v })} />
          </fieldset>
          <div className="sm:col-span-2"><Button variant="primary" type="submit" loading={busy}>{t('set.save')}</Button></div>
        </form>
      </Card>

      <MfaCard sb={sb} />

      <Card aria-labelledby="del-h">
        <CardHeader id="del-h" title={t('set.del.title')} description={t('set.del.desc')} />
        <div className="p-4"><Button variant="danger" onClick={() => setDel(true)}>{t('set.del.button')}</Button></div>
      </Card>
      <ConfirmDialog
        open={del}
        onOpenChange={setDel}
        title={t('set.del.confirmTitle')}
        description={t('set.del.confirmDesc')}
        confirmLabel={t('set.del.button')}
        tone="danger"
        requireReason
        reasonLabel={t('set.del.typeLabel')}
        onConfirm={async (r) => {
          if (r.trim().toLowerCase() !== t('set.del.typeWord') && r.trim().toLowerCase() !== 'delete') {
            toast.error(t('set.del.typeError'));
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
            toast.error(t(e instanceof Error && /administrator role/i.test(e.message) ? 'set.del.adminFirst' : 'set.del.error'));
            return false;
          }
        }}
      />
    </div>
  );
}
