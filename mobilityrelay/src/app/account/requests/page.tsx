'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Badge, Button, PageHeader, Skeleton } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { myRequests, type MyRequest } from '@/lib/platform/api';
import { Thread } from '@/components/platform/thread';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { useDates, useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';
import { LoadError } from '@/components/load-error';

export default function MyRequestsPage() {
  const t = useT();
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: t('crumb.account') }, { label: t('crumb.requests') }]} />
      <PageHeader
        title={t('reqs.title')}
        description={t('reqs.lead')}
        actions={<Link href="/account/requests/new" className="btn-primary"><Plus className="h-5 w-5" aria-hidden /> {t('reqs.new')}</Link>}
      />
      <AuthGate>{({ sb }) => <List sb={sb} />}</AuthGate>
    </>
  );
}

function statusOf(r: MyRequest): { key: MessageKey; tone: 'accent' | 'warn' | 'info' | 'outline' | 'neutral' } {
  if (r.status === 'fulfilled') return { key: 'status.req.fulfilled', tone: 'accent' };
  if (r.status === 'cancelled') return { key: 'status.req.cancelled', tone: 'neutral' };
  if (r.status === 'closed') return { key: 'status.req.closed', tone: 'neutral' };
  if (r.handoff_status === 'handed_off') return { key: 'status.req.handedOff', tone: 'info' };
  if (r.handoff_status === 'reserved') return { key: 'status.req.reserved', tone: 'info' };
  if (r.handoff_status === 'approved') return { key: 'status.req.approved', tone: 'info' };
  if (r.verification === 'unverified') return { key: 'status.req.unverified', tone: 'warn' };
  return { key: 'status.req.waiting', tone: 'outline' };
}

const typeList = (t: (k: MessageKey) => string, types: string[]) => types.map((x) => t(('eq.' + x) as MessageKey)).join(' / ');

function List({ sb }: { sb: SupabaseClient }) {
  const t = useT();
  const { date: fmtDate, dateTime: fmtDateTime } = useDates();
  const tf = useTf();
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => myRequests(sb), [sb]);
  const [cancel, setCancel] = useState<MyRequest | null>(null);
  const [thread, setThread] = useState<string | null>(null);
  if (loading && !data) return <Skeleton className="h-48" />;
  if (error) return <LoadError onRetry={reload} />;
  if (!data!.length)
    return (
      <div className="border-t-2 border-ink/70 pt-5">
        <p className="text-xl font-bold">{t('reqs.empty.title')}</p>
        <p className="mt-1 text-lg text-ink-2">{t('reqs.empty.body')}</p>
        <Link href="/account/requests/new" className="btn-primary mt-4">{t('reqs.new')}</Link>
      </div>
    );
  return (
    <div className="space-y-10">
      {data!.map((r) => {
        const s = statusOf(r);
        const key = r.org_id + r.id;
        return (
          <article key={key} className="border-t-2 border-ink/70 pt-5" aria-labelledby={`r-${r.id}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id={`r-${r.id}`} className="text-xl font-bold">{typeList(t, r.accepted_types)}</h2>
                <p className="mt-1 text-base text-ink-2">{tf('reqs.meta', { id: r.id, org: r.org_name, date: fmtDate(r.submitted_at) })}</p>
              </div>
              <Badge tone={s.tone} className="text-base">{t(s.key)}</Badge>
            </div>
            <RequestTimeline r={r} />
            {r.handoff_status && r.item_type && (
              <div className="mt-4 space-y-1 border-l-4 border-accent bg-accent-soft/40 px-4 py-3 text-lg">
                <p><b>{t('reqs.setAside')}</b> {t(('eq.' + r.item_type) as MessageKey)}{r.item_description ? ` · ${r.item_description}` : ''}</p>
                {r.reserved_until && <p><b>{t('reqs.heldUntil')}</b> {fmtDateTime(r.reserved_until)}</p>}
                {r.pickup_note && <p><b>{t('reqs.pickup')}</b> {r.pickup_note}</p>}
                {r.org_public_address && (
                  <p>
                    <b>{t('reqs.orgAddress')}</b> {r.org_public_address} ·{' '}
                    <a className="link" href={`https://www.openstreetmap.org/directions?to=${encodeURIComponent(r.org_public_address)}`} target="_blank" rel="noreferrer">{t('reqs.directions')}</a>
                  </p>
                )}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <Button onClick={() => setThread(thread === key ? null : key)} aria-expanded={thread === key}>{t('reqs.messages')}</Button>
              {r.status === 'active' && !r.handoff_status && <Button variant="danger" onClick={() => setCancel(r)}>{t('reqs.cancel')}</Button>}
            </div>
            {thread === key && <Thread sb={sb} orgId={r.org_id} requestId={r.id} />}
          </article>
        );
      })}
      <ConfirmDialog
        open={!!cancel}
        onOpenChange={(v) => !v && setCancel(null)}
        title={tf('reqs.cancel.title', { id: cancel?.id ?? '' })}
        description={t('reqs.cancel.body')}
        confirmLabel={t('reqs.cancel.confirm')}
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          try {
            await rpc(sb, 'mr_cancel_my_request', { p_org: cancel!.org_id, p_id: cancel!.id, p_reason: reason });
            toast.success(t('reqs.cancel.done'));
            reload();
            return true;
          } catch {
            toast.error(t('reqs.cancel.error'));
            return false;
          }
        }}
      />
    </div>
  );
}

/** Plain-language progress: what happened, what is happening now, who acts next. */
function RequestTimeline({ r }: { r: MyRequest }) {
  const t = useT();
  const tf = useTf();
  if (r.status === 'cancelled' || r.status === 'closed') return null;
  const h = r.handoff_status;
  const done = [
    true,
    r.verification === 'verified',
    !!h && ['approved', 'reserved', 'handed_off', 'completed'].includes(h),
    !!h && ['reserved', 'handed_off', 'completed'].includes(h),
    (!!h && ['handed_off', 'completed'].includes(h)) || r.status === 'fulfilled',
  ];
  const current = done.findIndex((x) => !x);
  return (
    <ol className="mt-5 space-y-3" aria-label={t('reqs.progress')}>
      {done.map((isDone, i) => (
        <li key={i} className="flex items-start gap-3 text-lg" aria-current={i === current ? 'step' : undefined}>
          <span
            aria-hidden
            className={
              isDone
                ? 'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink'
                : i === current
                  ? 'mt-0.5 h-7 w-7 shrink-0 rounded-full border-[3px] border-accent'
                  : 'mt-0.5 h-7 w-7 shrink-0 rounded-full border-2 border-line'
            }
          >
            {isDone && <Check className="h-4 w-4" />}
          </span>
          <span>
            <span className={isDone || i === current ? 'font-bold text-ink' : 'text-ink-2'}>{t(`tl.${i + 1}` as MessageKey)}</span>
            <span className="sr-only"> {isDone ? t('tl.done') : i === current ? t('tl.current') : t('tl.notYet')}</span>
            {i === current && i > 0 && (
              <span className="block text-base text-ink-2">
                {tf('tl.who', { who: t(`tl.who.${i + 1}` as MessageKey) })} {i >= 1 && i <= 3 ? t(`tl.now.${Math.min(i + 1, 4)}` as MessageKey) : ''}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
