'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Card, Checkbox, Field, Input, PageHeader, Textarea } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { rpc } from '@/lib/supabase/client';
import { REGIONS, REGION_NAMES } from '@/lib/engine/geo';

export default function RegisterOrgPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { label: 'Register an organization' }]} />
      <PageHeader
        title="Register your organization"
        description="For equipment closets, loan programs, clinics and nonprofits that inspect and hand off donated mobility equipment. New organizations start unverified: they can set up inventory privately, but nothing is public and no donor or recipient can choose them until a MobilityRelay administrator verifies them."
      />
      <AuthGate title="Registering an organization">{({ sb }) => <Form sb={sb} />}</AuthGate>
    </>
  );
}

function Form({ sb }: { sb: SupabaseClient }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [d, setD] = useState({ name: '', description: '', address: '', website: '', town: 'Charlotte', regions: ['Charlotte'] as string[] });
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  return (
    <Card className="p-5">
      <form
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const v: Record<string, string> = {};
          if (d.name.trim().length < 3) v.name = 'Enter the organization’s name';
          if (d.website && !/^https:\/\/[^\s]+\.[^\s]+$/.test(d.website.trim())) v.website = 'Use a full https:// address';
          if (!d.regions.length) v.regions = 'Choose at least one area you serve';
          setErr(v);
          if (Object.keys(v).length) return;
          setBusy(true);
          try {
            const p = REGIONS[d.town]!;
            const id = await rpc<string>(sb, 'mr_register_organization', {
              p: { name: d.name, description: d.description, publicAddress: d.address, website: d.website.trim(), lat: p.lat, lng: p.lng, serviceRegions: d.regions },
            });
            try {
              localStorage.setItem('mobilityrelay:active-org', id);
            } catch {
              /* ignore */
            }
            toast.success('Organization registered. Next: apply for verification.');
            router.push('/org/settings');
          } catch (e2) {
            toast.error(e2 instanceof Error ? e2.message : 'Could not register');
          }
          setBusy(false);
        }}
      >
        <Field label="Organization name" htmlFor="o-n" error={err.name}>
          <Input id="o-n" value={d.name} maxLength={100} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="Website" htmlFor="o-w" optional error={err.website} hint="Helps the administrator verify you.">
          <Input id="o-w" type="url" placeholder="https://" value={d.website} onChange={(e) => set('website', e.target.value)} />
        </Field>
        <Field label="What you do" htmlFor="o-d" optional className="sm:col-span-2">
          <Textarea id="o-d" value={d.description} maxLength={600} onChange={(e) => set('description', e.target.value)} />
        </Field>
        <Field label="Public pickup address" htmlFor="o-a" optional hint="Shown to the public once verified. Use a business address, never a home." className="sm:col-span-2">
          <Input id="o-a" value={d.address} maxLength={200} onChange={(e) => set('address', e.target.value)} />
        </Field>
        <Field label="Town for the map pin" htmlFor="o-t" hint="The pin is placed at the town centre.">
          <select id="o-t" className="h-10 w-full rounded border border-line bg-surface px-3 text-sm" value={d.town} onChange={(e) => set('town', e.target.value)}>
            {REGION_NAMES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Areas you serve</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {REGION_NAMES.map((r) => <Checkbox key={r} label={r} checked={d.regions.includes(r)} onChange={(v) => set('regions', v ? [...d.regions, r] : d.regions.filter((x) => x !== r))} />)}
          </div>
          {err.regions && <p className="mt-1 text-xs font-medium text-danger" role="alert">{err.regions}</p>}
        </fieldset>
        <div className="sm:col-span-2 border-t border-line pt-4">
          <Button variant="primary" type="submit" loading={busy}>Register organization</Button>
        </div>
      </form>
    </Card>
  );
}
