'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { fmtDate } from '@/components/status';
import { myDonations, type MyDonation } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';

export default function MyDonationsPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { label: 'My donations' }]} />
      <PageHeader
        title="My donations"
        description="Track each item from submission through inspection to handoff."
        actions={<Link href="/account/donations/new" className="inline-flex h-10 items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent/90"><Plus className="h-4 w-4" aria-hidden /> Donate an item</Link>}
      />
      <AuthGate title="Your donations">{({ sb }) => <List sb={sb} />}</AuthGate>
    </>
  );
}

const STAGES = ['Submitted', 'Inspected', 'Available', 'Set aside', 'Handed off'];
function stage(d: MyDonation): number {
  if (d.availability === 'handed_off') return 4;
  if (d.availability === 'reserved') return 3;
  if (d.inspection === 'approved') return 2;
  return 0;
}

function List({ sb }: { sb: SupabaseClient }) {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => myDonations(sb), [sb]);
  const [withdraw, setWithdraw] = useState<MyDonation | null>(null);
  if (loading && !data) return <Skeleton className="h-48" />;
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  if (!data!.length) return <Card><EmptyState title="No donations yet" action={<Link href="/account/donations/new" className="font-medium text-accent hover:underline">Donate an item</Link>}>Items you donate appear here with their inspection and handoff status.</EmptyState></Card>;
  return (
    <div className="space-y-3">
      {data!.map((d) => {
        const st = stage(d);
        const closed = d.availability === 'withdrawn' || d.inspection === 'rejected';
        return (
          <Card key={d.org_id + d.id} as="article" className="p-4" aria-labelledby={`d-${d.id}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id={`d-${d.id}`} className="font-bold">{d.type}{d.brand ? ` · ${d.brand}` : ''}{d.model ? ` ${d.model}` : ''}</h2>
                <p className="text-sm text-ink-2">{d.description}</p>
                <p className="text-xs text-ink-3">{d.id} · {d.org_name} · submitted {fmtDate(d.received_at)}</p>
              </div>
              {d.availability === 'withdrawn' ? <Badge>Withdrawn</Badge> : d.inspection === 'rejected' ? <Badge tone="danger">Not accepted</Badge> : d.inspection === 'pending' ? <Badge tone="warn">Awaiting inspection</Badge> : <Badge tone="accent">{STAGES[st]}</Badge>}
            </div>
            {!closed && (
              <ol className="mt-3 flex flex-wrap gap-2 text-xs" aria-label="Progress">
                {STAGES.map((s, i) => (
                  <li key={s} className={i <= st ? 'rounded bg-accent-soft px-2 py-0.5 font-medium text-accent' : 'rounded bg-sunken px-2 py-0.5 text-ink-3'}>
                    {s}{i <= st ? <span className="sr-only"> (done)</span> : null}
                  </li>
                ))}
              </ol>
            )}
            {d.inspection === 'rejected' && d.last_inspection_note && <p className="mt-2 text-sm text-ink-2"><b>Reason:</b> {d.last_inspection_note}</p>}
            {d.availability !== 'withdrawn' && d.availability !== 'reserved' && d.availability !== 'handed_off' && (
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="danger" onClick={() => setWithdraw(d)}>Withdraw</Button>
              </div>
            )}
          </Card>
        );
      })}
      <ConfirmDialog
        open={!!withdraw}
        onOpenChange={(v) => !v && setWithdraw(null)}
        title={`Withdraw ${withdraw?.id}?`}
        description="The organization will be told the item is no longer available. This cannot be undone here."
        confirmLabel="Withdraw donation"
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          try {
            await rpc(sb, 'mr_withdraw_my_donation', { p_org: withdraw!.org_id, p_id: withdraw!.id, p_reason: reason });
            toast.success('Donation withdrawn.');
            reload();
            return true;
          } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Could not withdraw');
            return false;
          }
        }}
      />
    </div>
  );
}
