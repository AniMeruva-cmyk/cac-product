'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { fmtDate, fmtDateTime } from '@/components/status';
import { myRequests, type MyRequest } from '@/lib/platform/api';
import { Thread } from '@/components/platform/thread';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';

export default function MyRequestsPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { label: 'My requests' }]} />
      <PageHeader
        title="My requests"
        description="Each request is verified by the organization, then matched with compatible equipment that staff have inspected. A match is not a medical fitting; the organization confirms fit with you."
        actions={<Link href="/account/requests/new" className="inline-flex h-10 items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent/90"><Plus className="h-4 w-4" aria-hidden /> New request</Link>}
      />
      <AuthGate title="Your requests">{({ sb }) => <List sb={sb} />}</AuthGate>
    </>
  );
}

function statusText(r: MyRequest): { label: string; tone: 'accent' | 'warn' | 'info' | 'outline' | 'neutral' } {
  if (r.status === 'fulfilled') return { label: 'Fulfilled', tone: 'accent' };
  if (r.status === 'cancelled' || r.status === 'closed') return { label: r.status === 'cancelled' ? 'Cancelled' : 'Closed', tone: 'neutral' };
  if (r.handoff_status === 'handed_off') return { label: 'Handed off', tone: 'info' };
  if (r.handoff_status === 'reserved') return { label: 'Pickup scheduled', tone: 'info' };
  if (r.handoff_status === 'approved') return { label: 'Equipment set aside for you', tone: 'info' };
  if (r.verification === 'unverified') return { label: 'The organization is reviewing your request', tone: 'warn' };
  return { label: 'On the waiting list for equipment that fits', tone: 'outline' };
}

function List({ sb }: { sb: SupabaseClient }) {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => myRequests(sb), [sb]);
  const [cancel, setCancel] = useState<MyRequest | null>(null);
  const [thread, setThread] = useState<string | null>(null);
  if (loading && !data) return <Skeleton className="h-48" />;
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  if (!data!.length) return <Card><EmptyState title="No requests yet" action={<Link href="/account/requests/new" className="font-medium text-accent hover:underline">Request equipment</Link>}>Your requests and their status appear here.</EmptyState></Card>;
  return (
    <div className="space-y-3">
      {data!.map((r) => {
        const s = statusText(r);
        const key = r.org_id + r.id;
        return (
          <Card key={key} as="article" className="p-4" aria-labelledby={`r-${r.id}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id={`r-${r.id}`} className="font-bold">{r.accepted_types.join(' or ')}</h2>
                <p className="text-xs text-ink-3">{r.id} · {r.org_name} · submitted {fmtDate(r.submitted_at)}</p>
              </div>
              <Badge tone={s.tone}>{s.label}</Badge>
            </div>
            <RequestTimeline r={r} />
            {r.handoff_status && r.item_type && (
              <div className="mt-2 rounded bg-sunken p-3 text-sm">
                <p><b>Set aside:</b> {r.item_type}{r.item_description ? ` — ${r.item_description}` : ''}</p>
                {r.reserved_until && <p><b>Held until:</b> {fmtDateTime(r.reserved_until)}</p>}
                {r.pickup_note && <p><b>Pickup:</b> {r.pickup_note}</p>}
                {r.org_public_address && <p><b>Organization:</b> {r.org_public_address} · <a className="text-accent underline" href={`https://www.openstreetmap.org/directions?to=${encodeURIComponent(r.org_public_address)}`} target="_blank" rel="noreferrer">Directions</a></p>}
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setThread(thread === key ? null : key)} aria-expanded={thread === key}>Messages</Button>
              {r.status === 'active' && !r.handoff_status && <Button size="sm" variant="danger" onClick={() => setCancel(r)}>Cancel request</Button>}
            </div>
            {thread === key && <Thread sb={sb} orgId={r.org_id} requestId={r.id} />}
          </Card>
        );
      })}
      <ConfirmDialog
        open={!!cancel}
        onOpenChange={(v) => !v && setCancel(null)}
        title={`Cancel ${cancel?.id}?`}
        description="The organization will remove it from the waiting list."
        confirmLabel="Cancel request"
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          try {
            await rpc(sb, 'mr_cancel_my_request', { p_org: cancel!.org_id, p_id: cancel!.id, p_reason: reason });
            toast.success('Request cancelled.');
            reload();
            return true;
          } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Could not cancel');
            return false;
          }
        }}
      />
    </div>
  );
}

/** Plain-language progress: what happened, what is happening now, who acts next. */
function RequestTimeline({ r }: { r: MyRequest }) {
  if (r.status === 'cancelled' || r.status === 'closed') return null;
  const h = r.handoff_status;
  const stages = [
    { t: 'You sent your request', who: 'You', done: true },
    { t: 'The organization checks your request', who: 'Organization staff', done: r.verification === 'verified' },
    { t: 'Equipment that fits is set aside for you', who: 'Organization coordinator', done: !!h && ['approved', 'reserved', 'handed_off', 'completed'].includes(h) },
    { t: 'Pickup or delivery is arranged', who: 'Organization coordinator, with you', done: !!h && ['reserved', 'handed_off', 'completed'].includes(h) },
    { t: 'You have the equipment', who: 'You and the organization', done: (!!h && ['handed_off', 'completed'].includes(h)) || r.status === 'fulfilled' },
  ];
  const current = stages.findIndex((x) => !x.done);
  return (
    <ol className="mt-3 space-y-2" aria-label="Progress of this request">
      {stages.map((st, i) => (
        <li key={st.t} className="flex items-start gap-3 text-base" aria-current={i === current ? 'step' : undefined}>
          <span aria-hidden className={st.done ? 'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-ink' : i === current ? 'mt-0.5 h-6 w-6 shrink-0 rounded-full border-2 border-accent' : 'mt-0.5 h-6 w-6 shrink-0 rounded-full border-2 border-line'}>
            {st.done ? '✓' : ''}
          </span>
          <span>
            <span className={st.done || i === current ? 'font-bold text-ink' : 'text-ink-2'}>{st.t}</span>
            <span className="sr-only">{st.done ? ' (done)' : i === current ? ' (happening now)' : ' (not yet)'}</span>
            {i === current && <span className="block text-sm text-ink-2">Who: {st.who}. {i === 1 ? 'You don’t need to do anything right now.' : i === 2 ? 'This happens when suitable equipment is available. You’ll get a message.' : 'Watch for a message from the organization.'}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
