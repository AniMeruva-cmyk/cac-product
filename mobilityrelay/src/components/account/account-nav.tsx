'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/primitives';

const ITEMS = [
  { href: '/account', label: 'Overview' },
  { href: '/account/donations', label: 'My donations' },
  { href: '/account/requests', label: 'My requests' },
  { href: '/account/saved', label: 'Saved listings' },
  { href: '/account/notifications', label: 'Notifications' },
  { href: '/account/settings', label: 'Profile & settings' },
  { href: '/org/settings', label: 'Organization' },
];

export function AccountNav() {
  const path = usePathname();
  return (
    <nav aria-label="Account" className="lg:sticky lg:top-24 lg:self-start">
      <ul className="flex gap-1 overflow-x-auto lg:block lg:space-y-0.5">
        {ITEMS.map((i) => {
          const active = i.href === '/account' ? path === '/account' : path.startsWith(i.href);
          return (
            <li key={i.href} className="shrink-0">
              <Link href={i.href} aria-current={active ? 'page' : undefined} className={cn('block whitespace-nowrap rounded px-3 py-2 text-sm', active ? 'bg-accent-soft font-medium text-accent' : 'text-ink-2 hover:bg-sunken hover:text-ink')}>
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
