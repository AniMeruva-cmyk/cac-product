'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Badge, Button, PageHeader, Skeleton } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { LoadError } from '@/components/load-error';
import { myDonations, type MyDonation } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { useDates, useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

export default function MyDonationsPage() {
  const t = useT();
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: t('crumb.account') }, { label: t('crumb.donations') }]} />
      <PageHeader
        title={t('dons.title')}
        description={t('dons.lead')}
        actions={<Link href="/account/donations/new" className="btn-primary"><Plus className="h-5 w-5" aria-hidden /> {t('dons.new')}</Link>}
      />
      <AuthGate>{({ sb }) => <List sb={sb} />}</AuthGate>
    </>
  );
}

function stage(d: MyDonation): number {
  if (d.availability === 'handed_off') return 4;
  if (d.availability === 'reserved') return 3;
  if (d.inspection === 'approved') return 2;
  return 0;
}

function donationStatus(d: MyDonation): { key: MessageKey; tone: 'accent' | 'warn' | 'danger' | 'info' | 'neutral' } {
  if (d.availability === 'withdrawn') return { key: 'status.don.withdrawn', tone: 'neutral' };
  if (d.inspection === 'rejected') return { key: 'status.don.rejected', tone: 'danger' };
  if (d.inspection === 'pending') return { key: 'status.don.pending', tone: 'warn' };
  if (d.availability === 'handed_off') return { key: 'status.don.handedOff', tone: 'accent' };
  if (d.availability === 'reserved') return { key: 'status.don.reserved', tone: 'info' };
  return { key: 'status.don.available', tone: 'accent' };
}

function List({ sb }: { sb: SupabaseClient }) {
  const t = useT();
  const { date: fmtDate } = useDates();
  const tf = useTf();
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => myDonations(sb), [sb]);
  const [withdraw, setWithdraw] = useState<MyDonation | null>(null);
  if (loading && !data) return <Skeleton className="h-48" />;
  if (error) return <LoadError onRetry={reload} />;
  if (!data!.length)
    return (
      <div className="border-t-2 border-ink/70 pt-5">
        <p className="text-xl font-bold">{t('dons.empty.title')}</p>
        <p className="mt-1 text-lg text-ink-2">{t('dons.empty.body')}</p>
        <Link href="/account/donations/new" className="btn-primary mt-4">{t('dons.new')}</Link>
      </div>
    );
  return (
    <div className="space-y-10">
      {data!.map((d) => {
        const st = stage(d);
        const s = donationStatus(d);
        const closed = d.availability === 'withdrawn' || d.inspection === 'rejected';
        return (
          <article key={d.org_id + d.id} className="border-t-2 border-ink/70 pt-5" aria-labelledby={`d-${d.id}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id={`d-${d.id}`} className="text-xl font-bold">
                  {t(('eq.' + d.type) as MessageKey)}
                  {d.brand ? ` · ${d.brand}` : ''}
                  {d.model ? ` ${d.model}` : ''}
                </h2>
                {d.description && <p className="mt-1 text-lg text-ink-2">{d.description}</p>}
                <p className="mt-1 text-base text-ink-2">{tf('dons.meta', { id: d.id, org: d.org_name, date: fmtDate(d.received_at) })}</p>
              </div>
              <Badge tone={s.tone} className="text-base">{t(s.key)}</Badge>
            </div>
            {!closed && (
              <ol className="mt-4 grid grid-cols-5 gap-1" aria-label={t('reqs.progress')}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <li key={i} className="text-sm sm:text-base" aria-current={i === st ? 'step' : undefined}>
                    <span aria-hidden className={`block h-1.5 rounded-full ${i <= st ? 'bg-accent' : 'bg-line'}`} />
                    <span className={`mt-1 block ${i <= st ? 'font-bold text-ink' : 'text-ink-2'}`}>
                      {t(`dons.stage.${i}` as MessageKey)}
                      <span className="sr-only"> {i <= st ? t('tl.done') : t('tl.notYet')}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {d.inspection === 'rejected' && d.last_inspection_note && (
              <p className="mt-3 text-lg text-ink"><b>{t('dons.reason')}</b> {d.last_inspection_note}</p>
            )}
            {d.availability !== 'withdrawn' && d.availability !== 'reserved' && d.availability !== 'handed_off' && (
              <div className="mt-4">
                <Button variant="danger" onClick={() => setWithdraw(d)}>{t('dons.withdraw')}</Button>
              </div>
            )}
          </article>
        );
      })}
      <ConfirmDialog
        open={!!withdraw}
        onOpenChange={(v) => !v && setWithdraw(null)}
        title={tf('dons.withdraw.title', { id: withdraw?.id ?? '' })}
        description={t('dons.withdraw.body')}
        confirmLabel={t('dons.withdraw.confirm')}
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          try {
            await rpc(sb, 'mr_withdraw_my_donation', { p_org: withdraw!.org_id, p_id: withdraw!.id, p_reason: reason });
            toast.success(t('dons.withdraw.done'));
            reload();
            return true;
          } catch {
            toast.error(t('dons.withdraw.error'));
            return false;
          }
        }}
      />
    </div>
  );
}
