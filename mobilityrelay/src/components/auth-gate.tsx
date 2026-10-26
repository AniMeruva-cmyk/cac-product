'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/primitives';
import { useSession } from '@/lib/supabase/client';
import { useT } from '@/lib/i18n';

/** Honest notice shown when the hosted database is not configured on this deployment. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function NotConfigured(_props: { what?: string } = {}) {
  const t = useT();
  return (
    <div role="status" className="border-l-4 border-warn bg-warn-soft/60 px-5 py-4 text-base text-ink">
      <p className="font-bold">{t('gate.notConfigured.title')}</p>
      <p className="mt-1">
        {t('gate.notConfigured.body')}{' '}
        <Link href="/demo" className="link">
          {t('gate.notConfigured.link')}
        </Link>
        .
      </p>
    </div>
  );
}

/** Renders children only for signed-in users of a configured deployment. */
export function AuthGate({ children }: { children: (ctx: { session: Session; sb: SupabaseClient }) => ReactNode; title?: string }) {
  const t = useT();
  const { configured, loading, session, sb } = useSession();
  const path = usePathname();
  if (!configured) return <NotConfigured />;
  if (loading || (session && !sb))
    return (
      <div className="space-y-3" aria-busy="true" aria-label={t('gate.loading')}>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40" />
      </div>
    );
  if (!session || !sb)
    return (
      <div className="max-w-xl border-t-2 border-ink/70 pt-5">
        <p className="text-xl font-bold text-ink">{t('gate.signin.title')}</p>
        <p className="mt-2 text-lg text-ink-2">{t('gate.signin.body')}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href={`/login?next=${encodeURIComponent(path)}`} className="btn-primary">
            {t('login.submit')}
          </Link>
          <Link href={`/signup?next=${encodeURIComponent(path)}`} className="btn-secondary">
            {t('login.create')}
          </Link>
        </div>
      </div>
    );
  return <>{children({ session, sb })}</>;
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 text-sm text-ink-2">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden>/</span>}
            {it.href ? (
              <Link href={it.href} className="hover:text-ink hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
