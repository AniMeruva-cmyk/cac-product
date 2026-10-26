'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/primitives';
import { useT } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

const ITEMS: { href: string; label: MessageKey }[] = [
  { href: '/account', label: 'acct.nav.overview' },
  { href: '/account/donations', label: 'acct.nav.donations' },
  { href: '/account/requests', label: 'acct.nav.requests' },
  { href: '/account/saved', label: 'acct.nav.saved' },
  { href: '/account/notifications', label: 'acct.nav.notifications' },
  { href: '/account/settings', label: 'acct.nav.settings' },
  { href: '/org/settings', label: 'acct.nav.org' },
];

export function AccountNav() {
  const path = usePathname();
  const t = useT();
  return (
    <nav aria-label={t('acct.nav')} className="lg:sticky lg:top-24 lg:self-start">
      <ul className="flex gap-1 overflow-x-auto lg:block lg:space-y-0.5">
        {ITEMS.map((i) => {
          const active = i.href === '/account' ? path === '/account' : path.startsWith(i.href);
          return (
            <li key={i.href} className="shrink-0">
              <Link href={i.href} aria-current={active ? 'page' : undefined} className={cn('flex min-h-11 items-center whitespace-nowrap rounded border-l-4 px-3 text-base', active ? 'border-accent bg-accent-soft font-bold text-ink' : 'border-transparent text-ink-2 hover:bg-sunken hover:text-ink')}>
                {t(i.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
