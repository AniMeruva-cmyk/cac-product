'use client';

import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Card, EmptyState, PageHeader, Skeleton } from '@/components/ui/primitives';
import { ListingCard } from '@/components/platform/listing-card';
import { mySaved, searchListings } from '@/lib/platform/api';
import { useAsync } from '@/lib/use-async';

export default function SavedPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { label: 'Saved listings' }]} />
      <PageHeader title="Saved listings" description="Listings you bookmarked. Saving does not reserve anything; availability can change at any time." />
      <AuthGate title="Saved listings">{({ sb }) => <Saved sb={sb} />}</AuthGate>
    </>
  );
}

function Saved({ sb }: { sb: SupabaseClient }) {
  const { data, loading, error, reload } = useAsync(async () => {
    const saved = await mySaved(sb);
    if (!saved.length) return { saved, listings: [] };
    const all = await searchListings(sb, { limit: 200 });
    const keys = new Set(saved.map((s) => s.org_id + '|' + s.equipment_id));
    return { saved, listings: all.filter((l) => keys.has(l.org_id + '|' + l.id)) };
  }, [sb]);
  if (loading && !data) return <Skeleton className="h-48" />;
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  const { saved, listings } = data!;
  if (!saved.length) return <Card><EmptyState title="Nothing saved yet" action={<Link href="/find" className="font-medium text-accent hover:underline">Find equipment</Link>}>Use “Save” on any listing to keep it here.</EmptyState></Card>;
  const gone = saved.length - listings.length;
  return (
    <>
      {gone > 0 && <p className="mb-3 text-sm text-ink-2" role="status">{gone} saved {gone === 1 ? 'item is' : 'items are'} no longer available (matched, withdrawn or reserved).</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {listings.map((l) => <ListingCard key={l.org_id + l.id} l={l} sb={sb} saved onSavedChange={() => reload()} />)}
      </div>
    </>
  );
}
