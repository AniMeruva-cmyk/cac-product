'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/primitives';
import { useSession } from '@/lib/supabase/client';

/** Honest notice shown when the hosted database is not configured on this deployment. */
export function NotConfigured({ what = 'This feature' }: { what?: string }) {
  return (
    <div role="status" className="rounded-md border border-warn/40 bg-warn-soft p-5 text-sm text-warn">
      <p className="font-bold">{what} needs the live service, which is not configured on this deployment yet.</p>
      <p className="mt-1">
        Nothing here is simulated. You can try every workflow with fictional data in the{' '}
        <Link href="/demo" className="font-bold underline">
          interactive demo
        </Link>
        .
      </p>
    </div>
  );
}

/** Renders children only for signed-in users of a configured deployment. */
export function AuthGate({ children, title }: { children: (ctx: { session: Session; sb: SupabaseClient }) => ReactNode; title?: string }) {
  const { configured, loading, session, sb } = useSession();
  const path = usePathname();
  if (!configured) return <NotConfigured what={title ?? 'Your account'} />;
  if (loading || (session && !sb))
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40" />
      </div>
    );
  if (!session || !sb)
    return (
      <div className="max-w-lg rounded-md border border-line bg-surface p-5">
        <p className="font-bold text-ink">Sign in to continue</p>
        <p className="mt-1 text-sm text-ink-2">{title ? `${title} requires an account.` : 'This page requires an account.'} Accounts are free and ask only for an email address.</p>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <Link href={`/login?next=${encodeURIComponent(path)}`} className="inline-flex h-10 items-center rounded bg-accent px-4 font-medium text-accent-ink hover:bg-accent/90">
            Sign in
          </Link>
          <Link href={`/signup?next=${encodeURIComponent(path)}`} className="inline-flex h-10 items-center rounded border border-line px-4 font-medium text-ink hover:bg-sunken">
            Create an account
          </Link>
        </div>
      </div>
    );
  return <>{children({ session, sb })}</>;
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 text-[13px] text-ink-2">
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
