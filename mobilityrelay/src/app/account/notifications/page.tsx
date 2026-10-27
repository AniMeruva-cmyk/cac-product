'use client';

import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, PageHeader, Skeleton } from '@/components/ui/primitives';
import { LoadError } from '@/components/load-error';
import { useDates, useLang, useT, useTf } from '@/lib/i18n';
import { es, type MessageKey } from '@/lib/i18n/dict';
import { myNotifications } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';

export default function NotificationsPage() {
  const t = useT();
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: t('crumb.account') }, { label: t('notes.title') }]} />
      <PageHeader title={t('notes.title')} description={t('notes.lead')} />
      <AuthGate>{({ sb }) => <List sb={sb} />}</AuthGate>
    </>
  );
}

function List({ sb }: { sb: SupabaseClient }) {
  const t = useT();
  const { dateTime: fmtDateTime } = useDates();
  const tf = useTf();
  const { lang } = useLang();
  const { data, loading, error, reload } = useAsync(() => myNotifications(sb, 100), [sb]);
  // Known kinds get a translated title; anything else shows the stored (English) title.
  const title = (n: { kind: string; title: string }) => {
    const key = ('note.kind.' + n.kind) as MessageKey;
    return lang === 'es' && key in es ? t(key) : n.title;
  };
  if (loading && !data) return <Skeleton className="h-48" />;
  if (error) return <LoadError onRetry={reload} />;
  const unread = data!.filter((n) => !n.read_at).length;
  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink/70 pb-3">
        <span className="text-lg font-bold" aria-live="polite">{tf('notes.unread', { n: unread })}</span>
        <Button disabled={!unread} onClick={async () => { await rpc(sb, 'mr_mark_notifications_read', { p_ids: null }); reload(); }}>{t('notes.markRead')}</Button>
      </div>
      {data!.length === 0 ? (
        <p className="py-8 text-lg text-ink-2">{t('notes.empty')}</p>
      ) : (
        <ul className="divide-y divide-line">
          {data!.map((n) => (
            <li key={n.id} className="py-4">
              <p className={n.read_at ? 'text-lg text-ink-2' : 'text-lg font-bold text-ink'}>
                {!n.read_at && <span className="sr-only">{t('notes.unreadSr')} </span>}
                {n.link ? <Link href={n.link} className="link">{title(n)}</Link> : title(n)}
              </p>
              {/* The database writes notification details in English; say so, and mark the language for screen readers. */}
              {n.body && (
                <p className="mt-1 text-base text-ink-2">
                  {lang === 'es' && <span>{t('note.details.en')} </span>}
                  <span lang="en">{n.body}</span>
                </p>
              )}
              <p className="mt-1 text-base text-ink-2"><time dateTime={n.created_at}>{fmtDateTime(n.created_at)}</time></p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
