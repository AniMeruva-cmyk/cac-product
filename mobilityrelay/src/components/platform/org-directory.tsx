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

/** Only organizations a platform administrator has verified are listed. */
export function OrgDirectory() {
  const configured = !!getSupabaseConfig();
  const [orgs, setOrgs] = useState<PublicOrg[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!configured) return;
    getClient().then((sb) => sb && publicOrganizations(sb).then(setOrgs).catch((e) => setErr(e instanceof Error ? e.message : 'Could not load')));
  }, [configured]);
  if (!configured) return <NotConfigured what="The organization directory" />;
  if (err) return <p role="alert" className="text-danger">{err}</p>;
  if (!orgs) return <Skeleton className="h-64" />;
  if (!orgs.length)
    return (
      <Card>
        <EmptyState title="No verified organizations yet" action={<Link href="/org/register" className="font-medium text-accent hover:underline">Register your organization</Link>}>
          MobilityRelay lists an organization only after an administrator verifies it. We would rather show an empty list than an unverified one.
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
                <h2 className="font-bold">{o.name}</h2>
                <Badge tone="accent">Verified</Badge>
              </div>
              {o.description && <p className="mt-1 text-sm text-ink-2">{o.description}</p>}
              <p className="mt-2 text-sm text-ink-2">{o.available_items} items available · serves {o.service_regions.join(', ') || '—'}</p>
              <p className="mt-1 text-xs text-ink-3">{o.accepts_donations ? 'Accepting donations' : 'Not accepting donations'} · {o.accepts_requests ? 'accepting requests' : 'not accepting requests'}</p>
              <div className="mt-2 flex flex-wrap gap-4 text-sm">
                {o.public_address && (
                  <a className="inline-flex items-center gap-1 text-accent hover:underline" href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(o.public_address)}`} target="_blank" rel="noreferrer">
                    <MapPin className="h-4 w-4" aria-hidden /> {o.public_address}
                  </a>
                )}
                {safeHttpUrl(o.website) && (
                  <a className="inline-flex items-center gap-1 text-accent hover:underline" href={safeHttpUrl(o.website)!} target="_blank" rel="noreferrer noopener">
                    <ExternalLink className="h-4 w-4" aria-hidden /> Website
                  </a>
                )}
                <Link className="text-accent hover:underline" href={`/find?org=${o.id}`}>See equipment</Link>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {pins.length > 0 && <MapView className="h-[420px] lg:sticky lg:top-24" label="Participating organizations" points={pins.map((o) => ({ id: o.id, lat: o.lat!, lng: o.lng!, label: o.name, detail: o.public_address, kind: 'org' as const }))} />}
    </div>
  );
}
