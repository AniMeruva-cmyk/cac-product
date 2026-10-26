'use client';

import Link from 'next/link';
import { ArrowRight, Bell, Building2, HandHeart, Search, ShieldCheck } from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { Badge, Card, CardHeader, PageHeader, Skeleton, Stat } from '@/components/ui/primitives';
import { fmtDate } from '@/components/status';
import { myDonations, myMemberships, myNotifications, myRequests } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import type { SupabaseClient } from '@supabase/supabase-js';

export default function AccountPage() {
  return <AuthGate title="Your account">{({ sb, session }) => <Overview sb={sb} email={session.user.email ?? ''} />}</AuthGate>;
}

function Overview({ sb, email }: { sb: SupabaseClient; email: string }) {
  const { data, loading, error } = useAsync(async () => {
    const [donations, requests, notifications, memberships, isAdmin] = await Promise.all([myDonations(sb), myRequests(sb), myNotifications(sb, 20), myMemberships(sb), rpc<boolean>(sb, 'mr_is_platform_admin')]);
    return { donations, requests, notifications, memberships, isAdmin };
  }, [sb]);
  if (loading && !data) return <Skeleton className="h-64" />;
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  const d = data!;
  const activeDon = d.donations.filter((x) => x.availability !== 'withdrawn' && x.availability !== 'handed_off');
  const pendingDon = d.donations.filter((x) => x.inspection === 'pending' && x.availability === 'available');
  const handedOff = d.donations.filter((x) => x.availability === 'handed_off');
  const openReq = d.requests.filter((r) => r.status === 'active' || r.status === 'reserved');
  const matched = d.requests.filter((r) => r.handoff_status && ['approved', 'reserved', 'handed_off'].includes(r.handoff_status));
  const unread = d.notifications.filter((n) => !n.read_at).length;

  return (
    <>
      <PageHeader title="Your account" description={`Signed in as ${email}.`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active donations" value={activeDon.length} sub={`${pendingDon.length} awaiting inspection`} href="/account/donations" />
        <Stat label="Donations handed off" value={handedOff.length} tone={handedOff.length ? 'accent' : undefined} href="/account/donations" />
        <Stat label="Open requests" value={openReq.length} sub={`${matched.length} with equipment set aside`} href="/account/requests" />
        <Stat label="Unread notifications" value={unread} tone={unread ? 'warn' : undefined} href="/account/notifications" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card aria-labelledby="donor-h">
          <CardHeader id="donor-h" title="Donating equipment" description="Every donation is inspected by a participating organization before anyone can be matched with it." actions={<Link href="/account/donations/new" className="text-[13px] font-medium text-accent hover:underline">Donate an item</Link>} />
          {d.donations.length ? (
            <ul className="divide-y divide-line">
              {d.donations.slice(0, 4).map((x) => (
                <li key={x.org_id + x.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                  <span className="font-medium">{x.type}</span>
                  <span className="text-ink-3">{x.org_name}</span>
                  <Badge tone={x.inspection === 'approved' ? 'accent' : x.inspection === 'rejected' ? 'danger' : 'warn'} className="ml-auto">
                    {x.inspection === 'pending' ? 'Awaiting inspection' : x.inspection === 'approved' ? (x.availability === 'handed_off' ? 'Handed off' : x.availability === 'reserved' ? 'Set aside for someone' : 'Approved') : 'Not accepted'}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<HandHeart className="h-5 w-5" aria-hidden />} text="You haven’t donated anything yet." href="/account/donations/new" cta="Donate an item" />
          )}
        </Card>
        <Card aria-labelledby="recip-h">
          <CardHeader id="recip-h" title="Requesting equipment" description="Requests are verified by an organization, then matched with compatible, inspected equipment." actions={<Link href="/account/requests/new" className="text-[13px] font-medium text-accent hover:underline">New request</Link>} />
          {d.requests.length ? (
            <ul className="divide-y divide-line">
              {d.requests.slice(0, 4).map((r) => (
                <li key={r.org_id + r.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                  <span className="font-medium">{r.accepted_types.join(' or ')}</span>
                  <span className="text-ink-3">{fmtDate(r.submitted_at)}</span>
                  <Badge tone={r.handoff_status ? 'info' : r.status === 'fulfilled' ? 'accent' : 'outline'} className="ml-auto">
                    {r.status === 'fulfilled' ? 'Fulfilled' : r.handoff_status === 'reserved' ? 'Pickup scheduled' : r.handoff_status === 'approved' ? 'Equipment set aside' : r.verification === 'unverified' ? 'Awaiting verification' : r.status === 'active' ? 'On the waiting list' : r.status}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<Search className="h-5 w-5" aria-hidden />} text="No requests yet. Browse what’s available or tell an organization what you need." href="/find" cta="Find equipment" />
          )}
        </Card>
      </div>

      <Card className="mt-5" aria-labelledby="org-h">
        <CardHeader id="org-h" title="Organizations" description="Coordinators manage inventory, verify requests, and run matching for their organization." />
        <div className="space-y-2 px-4 py-3 text-sm">
          {d.memberships.length ? (
            d.memberships.map((m) => (
              <div key={m.org_id} className="flex flex-wrap items-center gap-2">
                <Building2 className="h-4 w-4 text-ink-3" aria-hidden />
                <span className="font-medium">{m.name}</span>
                <Badge tone={m.verification_status === 'verified' ? 'accent' : 'warn'}>{m.verification_status === 'verified' ? 'Verified' : m.verification_status === 'pending' ? 'Verification pending' : 'Not verified'}</Badge>
                <span className="text-ink-3">{m.role}</span>
                <Link
                  href="/org/dashboard"
                  onClick={() => {
                    try {
                      localStorage.setItem('mobilityrelay:active-org', m.org_id);
                    } catch {
                      /* ignore */
                    }
                  }}
                  className="ml-auto inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  Open workspace <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            ))
          ) : (
            <p className="text-ink-2">
              You are not part of an organization. <Link href="/org/register" className="font-medium text-accent hover:underline">Register your organization</Link> if you run an equipment-reuse program.
            </p>
          )}
          {d.isAdmin && (
            <p className="flex items-center gap-2 border-t border-line pt-2">
              <ShieldCheck className="h-4 w-4 text-accent" aria-hidden /> You are a platform administrator. <Link href="/admin" className="font-medium text-accent hover:underline">Review verification requests</Link>
            </p>
          )}
        </div>
      </Card>

      {d.notifications.length > 0 && (
        <Card className="mt-5" aria-labelledby="n-h">
          <CardHeader id="n-h" title="Recent notifications" actions={<Link href="/account/notifications" className="text-[13px] font-medium text-accent hover:underline">All notifications</Link>} />
          <ul className="divide-y divide-line">
            {d.notifications.slice(0, 5).map((n) => (
              <li key={n.id} className="flex gap-3 px-4 py-2.5 text-sm">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden />
                <span className={n.read_at ? 'text-ink-2' : 'font-medium text-ink'}>{n.title}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function Empty({ icon, text, href, cta }: { icon: React.ReactNode; text: string; href: string; cta: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-5 text-sm text-ink-2">
      <span className="text-ink-3">{icon}</span>
      <span className="flex-1">{text}</span>
      <Link href={href} className="font-medium text-accent hover:underline">
        {cta}
      </Link>
    </div>
  );
}
