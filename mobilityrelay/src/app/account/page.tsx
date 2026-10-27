'use client';

import Link from 'next/link';
import { ArrowRight, Bell, Building2, ShieldCheck } from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { Badge, PageHeader, Skeleton, Stat } from '@/components/ui/primitives';
import { LoadError } from '@/components/load-error';
import { MyInvitations } from '@/components/account/invitations';
import { useDates, useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';
import { myDonations, myMemberships, myNotifications, myRequests } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import type { SupabaseClient } from '@supabase/supabase-js';

export default function AccountPage() {
  return <AuthGate>{({ sb, session }) => <Overview sb={sb} email={session.user.email ?? ''} />}</AuthGate>;
}

function Overview({ sb, email }: { sb: SupabaseClient; email: string }) {
  const t = useT();
  const { date: fmtDate } = useDates();
  const tf = useTf();
  const { data, loading, error, reload } = useAsync(async () => {
    const [donations, requests, notifications, memberships, isAdmin] = await Promise.all([myDonations(sb), myRequests(sb), myNotifications(sb, 20), myMemberships(sb), rpc<boolean>(sb, 'mr_is_platform_admin')]);
    return { donations, requests, notifications, memberships, isAdmin };
  }, [sb]);
  if (loading && !data) return <Skeleton className="h-64" />;
  if (error) return <LoadError onRetry={reload} />;
  const d = data!;
  const activeDon = d.donations.filter((x) => x.availability !== 'withdrawn' && x.availability !== 'handed_off');
  const pendingDon = d.donations.filter((x) => x.inspection === 'pending' && x.availability === 'available');
  const handedOff = d.donations.filter((x) => x.availability === 'handed_off');
  const openReq = d.requests.filter((r) => r.status === 'active' || r.status === 'reserved');
  const matched = d.requests.filter((r) => r.handoff_status && ['approved', 'reserved', 'handed_off'].includes(r.handoff_status));
  const unread = d.notifications.filter((n) => !n.read_at).length;
  const donStatus = (x: (typeof d.donations)[number]): MessageKey =>
    x.availability === 'withdrawn' ? 'status.don.withdrawn' : x.inspection === 'rejected' ? 'status.don.rejected' : x.inspection === 'pending' ? 'status.don.pending' : x.availability === 'handed_off' ? 'status.don.handedOff' : x.availability === 'reserved' ? 'status.don.reserved' : 'status.don.available';
  const reqStatus = (r: (typeof d.requests)[number]): MessageKey =>
    r.status === 'fulfilled' ? 'status.req.fulfilled' : r.status === 'cancelled' ? 'status.req.cancelled' : r.status === 'closed' ? 'status.req.closed' : r.handoff_status === 'handed_off' ? 'status.req.handedOff' : r.handoff_status === 'reserved' ? 'status.req.reserved' : r.handoff_status === 'approved' ? 'status.req.approved' : r.verification === 'unverified' ? 'status.req.unverified' : 'status.req.waiting';

  return (
    <>
      <PageHeader title={t('acct.title')} description={tf('acct.signedInAs', { email })} />
      <MyInvitations sb={sb} onChange={reload} />
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        <Stat label={t('acct.stat.activeDon')} value={activeDon.length} sub={tf('acct.stat.activeDon.sub', { n: pendingDon.length })} href="/account/donations" />
        <Stat label={t('acct.stat.handedOff')} value={handedOff.length} tone={handedOff.length ? 'accent' : undefined} href="/account/donations" />
        <Stat label={t('acct.stat.openReq')} value={openReq.length} sub={tf('acct.stat.openReq.sub', { n: matched.length })} href="/account/requests" />
        <Stat label={t('acct.stat.unread')} value={unread} tone={unread ? 'warn' : undefined} href="/account/notifications" />
      </div>

      <div className="mt-12 grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <section aria-labelledby="donor-h">
          <SectionHead id="donor-h" title={t('acct.don.title')} lead={t('acct.don.lead')} href="/account/donations/new" cta={t('acct.don.cta')} />
          {d.donations.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {d.donations.slice(0, 4).map((x) => (
                <li key={x.org_id + x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-lg">
                  <span className="font-bold">{t(('eq.' + x.type) as MessageKey)}</span>
                  <span className="text-base text-ink-2">{x.org_name}</span>
                  <span className="ml-auto text-base font-medium">{t(donStatus(x))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-lg text-ink-2">{t('acct.don.empty')}</p>
          )}
        </section>
        <section aria-labelledby="recip-h">
          <SectionHead id="recip-h" title={t('acct.req.title')} lead={t('acct.req.lead')} href="/account/requests/new" cta={t('acct.req.cta')} />
          {d.requests.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {d.requests.slice(0, 4).map((r) => (
                <li key={r.org_id + r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-lg">
                  <span className="font-bold">{r.accepted_types.map((x) => t(('eq.' + x) as MessageKey)).join(' / ')}</span>
                  <span className="text-base text-ink-2">{fmtDate(r.submitted_at)}</span>
                  <span className="ml-auto text-base font-medium">{t(reqStatus(r))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-lg text-ink-2">
              {t('acct.req.empty')} <Link href="/find" className="link">{t('acct.req.emptyCta')}</Link>
            </p>
          )}
        </section>
      </div>

      <section className="mt-12" aria-labelledby="org-h">
        <SectionHead id="org-h" title={t('acct.org.title')} lead={t('acct.org.lead')} />
        <div className="space-y-3 text-lg">
          {d.memberships.length ? (
            d.memberships.map((m) => (
              <div key={m.org_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line pb-3">
                <Building2 className="h-5 w-5 text-ink-2" aria-hidden />
                <span className="font-bold">{m.name}</span>
                <Badge tone={m.verification_status === 'verified' ? 'accent' : 'warn'}>
                  {m.verification_status === 'verified' ? t('acct.org.verified') : m.verification_status === 'pending' ? t('acct.org.pending') : t('acct.org.unverified')}
                </Badge>
                <span className="text-base text-ink-2">{m.role}</span>
                <Link
                  href="/org/dashboard"
                  onClick={() => {
                    try {
                      localStorage.setItem('mobilityrelay:active-org', m.org_id);
                    } catch {
                      /* ignore */
                    }
                  }}
                  className="link ml-auto inline-flex min-h-12 items-center gap-1"
                >
                  {t('acct.org.open')} <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            ))
          ) : (
            <p className="text-ink-2">
              {t('acct.org.none')} <Link href="/org/register" className="link">{t('acct.org.register')}</Link> {t('acct.org.registerPost')}
            </p>
          )}
          {d.isAdmin && (
            <p className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-accent" aria-hidden /> {t('acct.admin')} <Link href="/admin" className="link">{t('acct.admin.link')}</Link>
            </p>
          )}
        </div>
      </section>

      {d.notifications.length > 0 && (
        <section className="mt-12" aria-labelledby="n-h">
          <SectionHead id="n-h" title={t('acct.notes.title')} href="/account/notifications" cta={t('acct.notes.all')} secondary />
          <ul className="divide-y divide-line border-y border-line">
            {d.notifications.slice(0, 5).map((n) => (
              <li key={n.id} className="flex gap-3 py-3 text-lg">
                <Bell className="mt-1 h-5 w-5 shrink-0 text-ink-2" aria-hidden />
                <span className={n.read_at ? 'text-ink-2' : 'font-bold text-ink'}>{n.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function SectionHead({ id, title, lead, href, cta, secondary }: { id: string; title: string; lead?: string; href?: string; cta?: string; secondary?: boolean }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="max-w-xl">
        <h2 id={id} className="text-2xl font-bold tracking-tight text-ink">{title}</h2>
        {lead && <p className="mt-1 text-lg text-ink-2">{lead}</p>}
      </div>
      {href && cta && (
        <Link href={href} className={secondary ? 'link inline-flex min-h-12 items-center text-lg' : 'btn-secondary'}>
          {cta}
        </Link>
      )}
    </div>
  );
}
