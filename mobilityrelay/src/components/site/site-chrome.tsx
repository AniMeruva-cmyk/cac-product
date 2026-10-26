'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Menu, X } from 'lucide-react';
import { Brand, ThemeToggle } from '@/components/brand';
import { cn } from '@/components/ui/primitives';
import { useSession } from '@/lib/supabase/client';

const LINKS = [
  { href: '/find', label: 'Find equipment' },
  { href: '/map', label: 'Map' },
  { href: '/donate', label: 'Donate' },
  { href: '/organizations', label: 'Organizations' },
  { href: '/how-it-works', label: 'How it works' },
];

function AccountLink() {
  const { configured, loading, session } = useSession();
  if (!configured || loading) return null;
  return session ? (
    <span className="flex items-center gap-1">
      <Link href="/account/notifications" className="rounded p-2 text-ink-2 hover:bg-sunken hover:text-ink" aria-label="Notifications">
        <Bell className="h-4 w-4" aria-hidden />
      </Link>
      <Link href="/account" className="rounded px-3 py-2 text-sm font-medium text-ink hover:bg-sunken">
        My account
      </Link>
    </span>
  ) : (
    <Link href="/login" className="rounded px-3 py-2 text-sm font-medium text-ink hover:bg-sunken">
      Sign in
    </Link>
  );
}

export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Brand />
        <nav aria-label="Site" className="ml-4 hidden items-center gap-0.5 text-sm lg:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? 'page' : undefined} className={cn('rounded px-3 py-2 hover:bg-sunken hover:text-ink', path === l.href ? 'font-medium text-ink' : 'text-ink-2')}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <div className="hidden sm:block">
            <AccountLink />
          </div>
          <Link href="/demo" className="inline-flex h-9 items-center rounded bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent/90">
            Explore interactive demo
          </Link>
          <button type="button" className="rounded p-2 text-ink-2 hover:bg-sunken lg:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="site-menu" aria-label={open ? 'Close menu' : 'Open menu'}>
            {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="site-menu" aria-label="Site" className="border-t border-line bg-surface px-4 py-3 lg:hidden">
          <ul className="space-y-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="block rounded px-3 py-2 text-[15px] text-ink hover:bg-sunken">
                  {l.label}
                </Link>
              </li>
            ))}
            <li className="sm:hidden">
              <AccountLink />
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-[13px] text-ink-2 sm:grid-cols-4 sm:px-6">
        <div className="sm:col-span-1">
          <p className="font-bold text-ink">MobilityRelay</p>
          <p className="mt-1">Matching donated mobility equipment to the people it fits. A 2026 Congressional App Challenge entry.</p>
        </div>
        <nav aria-label="Product" className="space-y-1">
          <p className="font-bold text-ink">Use it</p>
          <Link href="/find" className="block py-1 hover:text-ink">Find equipment</Link>
          <Link href="/donate" className="block py-1 hover:text-ink">Donate equipment</Link>
          <Link href="/organizations" className="block py-1 hover:text-ink">Participating organizations</Link>
          <Link href="/org/register" className="block py-1 hover:text-ink">Register an organization</Link>
        </nav>
        <nav aria-label="Learn" className="space-y-1">
          <p className="font-bold text-ink">Learn</p>
          <Link href="/how-it-works" className="block py-1 hover:text-ink">How it works</Link>
          <Link href="/methodology" className="block py-1 hover:text-ink">Methodology</Link>
          <Link href="/evidence" className="block py-1 hover:text-ink">Evidence lab</Link>
          <Link href="/architecture" className="block py-1 hover:text-ink">Architecture</Link>
          <Link href="/demo" className="block py-1 hover:text-ink">Interactive demo</Link>
        </nav>
        <nav aria-label="About" className="space-y-1">
          <p className="font-bold text-ink">About</p>
          <Link href="/about" className="block py-1 hover:text-ink">About</Link>
          <Link href="/accessibility" className="block py-1 hover:text-ink">Accessibility</Link>
          <Link href="/privacy" className="block py-1 hover:text-ink">Privacy</Link>
          <Link href="/terms" className="block py-1 hover:text-ink">Terms</Link>
          <Link href="/contact" className="block py-1 hover:text-ink">Contact</Link>
          <ThemeToggle />
        </nav>
      </div>
      <p className="border-t border-line px-4 py-3 text-center text-xs text-ink-3">MobilityRelay does not provide medical advice or fitting. Compatibility checks are logistical; qualified professionals decide what a person needs.</p>
    </footer>
  );
}
