'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Badge, Button, Card, EmptyState, Field, PageHeader, Skeleton, Textarea } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { fmtDate, fmtDateTime } from '@/components/status';
import { messages, myRequests, type MyRequest } from '@/lib/platform/api';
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
  if (r.verification === 'unverified') return { label: 'Awaiting verification', tone: 'warn' };
  return { label: 'On the waiting list', tone: 'outline' };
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

/** Private thread between the requester and the organization's coordinators. */
export function Thread({ sb, orgId, requestId, as = 'recipient' }: { sb: SupabaseClient; orgId: string; requestId: string; as?: 'recipient' | 'coordinator' }) {
  const toast = useToast();
  const { data, reload } = useAsync(() => messages(sb, orgId, requestId), [sb, orgId, requestId]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 rounded border border-line p-3">
      <p className="mb-2 text-xs text-ink-3">Private between you and {as === 'recipient' ? 'the organization' : 'the requester'}. Do not share medical details; contact details are never shown automatically.</p>
      <ol className="max-h-60 space-y-2 overflow-y-auto" aria-label="Messages">
        {(data ?? []).map((m) => (
          <li key={m.id} className={m.sender_role === as ? 'ml-8 rounded bg-accent-soft p-2 text-sm' : 'mr-8 rounded bg-sunken p-2 text-sm'}>
            <span className="block text-xs text-ink-3">{m.sender_role === as ? 'You' : m.sender_role === 'coordinator' ? 'Organization' : 'Requester'} · {fmtDateTime(m.created_at)}</span>
            {m.body}
          </li>
        ))}
        {data && !data.length && <li className="text-sm text-ink-2">No messages yet.</li>}
      </ol>
      <form
        className="mt-2 space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!body.trim()) return;
          setBusy(true);
          try {
            await rpc(sb, 'mr_send_message', { p_org: orgId, p_request: requestId, p_body: body });
            setBody('');
            reload();
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not send');
          }
          setBusy(false);
        }}
      >
        <Field label="Message" htmlFor={`msg-${requestId}`}>
          <Textarea id={`msg-${requestId}`} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Button size="sm" variant="primary" type="submit" loading={busy}>Send</Button>
      </form>
    </div>
  );
}
