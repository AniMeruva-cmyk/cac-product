'use client';

import { useEffect, useState } from 'react';
import { safeHttpUrl } from '@/lib/safe-url';
import { ExternalLink, MapPin } from 'lucide-react';
import { NotConfigured } from '@/components/auth-gate';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { MapView } from '@/components/platform/map-view';
import { publicOrganizations, type PublicOrg } from '@/lib/platform/api';
import { getClient } from '@/lib/supabase/client';
import { getSupabaseConfig } from '@/lib/supabase/config';
import Link from 'next/link';
import { LoadError } from '@/components/load-error';
import { useT, useTf } from '@/lib/i18n';

/** Only organizations a platform administrator has verified are listed. */
export function OrgDirectory() {
  const configured = !!getSupabaseConfig();
  const [orgs, setOrgs] = useState<PublicOrg[] | null>(null);
  const t = useT();
  const tf = useTf();
  const [err, setErr] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!configured) return;
    getClient().then((sb) => sb && publicOrganizations(sb).then((o) => { setOrgs(o); setErr(false); }).catch(() => setErr(true)));
  }, [configured, attempt]);
  if (!configured) return <NotConfigured />;
  if (err) return <LoadError onRetry={() => { setErr(false); setOrgs(null); setAttempt((n) => n + 1); }} />;
  if (!orgs) return <Skeleton className="h-64" />;
  if (!orgs.length)
    return (
      <Card>
        <EmptyState title={t('orgs.empty.title')} action={<Link href="/org/register" className="link">{t('orgs.empty.link')}</Link>}>
          {t('orgs.empty.body')}
        </EmptyState>
      </Card>
    );
  const pins = orgs.filter((o) => o.lat != null && o.lng != null);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <ul className="space-y-3">
        {orgs.map((o) => (
          <li key={o.id}>
            <Card as="article" className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-xl font-bold">{o.name}</h2>
                <Badge tone="accent">{t('orgs.verified')}</Badge>
              </div>
              {o.description && <p className="mt-1 text-lg text-ink-2">{o.description}</p>}
              <p className="mt-2 text-base text-ink-2">{tf('orgs.available', { n: o.available_items, areas: o.service_regions.join(', ') || '—' })}</p>
              <p className="mt-1 text-base text-ink-2">{t(o.accepts_donations ? 'orgs.donYes' : 'orgs.donNo')} · {t(o.accepts_requests ? 'orgs.reqYes' : 'orgs.reqNo')}</p>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-base">
                {o.public_address && (
                  <a className="link inline-flex min-h-11 items-center gap-1" href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(o.public_address)}`} target="_blank" rel="noreferrer">
                    <MapPin className="h-4 w-4" aria-hidden /> {o.public_address}
                  </a>
                )}
                {safeHttpUrl(o.website) && (
                  <a className="link inline-flex min-h-11 items-center gap-1" href={safeHttpUrl(o.website)!} target="_blank" rel="noreferrer noopener">
                    <ExternalLink className="h-4 w-4" aria-hidden /> {t('orgs.website')}
                  </a>
                )}
                <Link className="link inline-flex min-h-11 items-center" href={`/find?org=${o.id}`}>{t('orgs.see')}</Link>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {pins.length > 0 && <MapView className="h-[420px] lg:sticky lg:top-24" label={t('orgs.map')} points={pins.map((o) => ({ id: o.id, lat: o.lat!, lng: o.lng!, label: o.name, detail: o.public_address, kind: 'org' as const }))} />}
    </div>
  );
}
