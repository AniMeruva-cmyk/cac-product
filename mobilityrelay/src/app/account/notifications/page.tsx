'use client';

import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Card, EmptyState, PageHeader, Skeleton } from '@/components/ui/primitives';
import { fmtDateTime } from '@/components/status';
import { myNotifications } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';

export default function NotificationsPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { label: 'Notifications' }]} />
      <PageHeader title="Notifications" description="Updates about your donations, requests and organization. Notifications never include other people’s personal details." />
      <AuthGate title="Notifications">{({ sb }) => <List sb={sb} />}</AuthGate>
    </>
  );
}

function List({ sb }: { sb: SupabaseClient }) {
  const { data, loading, error, reload } = useAsync(() => myNotifications(sb, 100), [sb]);
  if (loading && !data) return <Skeleton className="h-48" />;
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  const unread = data!.filter((n) => !n.read_at).length;
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-line px-4 py-3 text-sm">
        <span>{unread} unread</span>
        <Button size="sm" disabled={!unread} onClick={async () => { await rpc(sb, 'mr_mark_notifications_read', { p_ids: null }); reload(); }}>Mark all read</Button>
      </div>
      {data!.length === 0 ? (
        <EmptyState title="No notifications yet" />
      ) : (
        <ul className="divide-y divide-line">
          {data!.map((n) => (
            <li key={n.id} className="px-4 py-3">
              <p className={n.read_at ? 'text-ink-2' : 'font-bold text-ink'}>
                {!n.read_at && <span className="sr-only">Unread: </span>}
                {n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}
              </p>
              {n.body && <p className="text-sm text-ink-2">{n.body}</p>}
              <p className="text-xs text-ink-3"><time dateTime={n.created_at}>{fmtDateTime(n.created_at)}</time></p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
