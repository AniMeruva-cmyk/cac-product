'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Menu, X } from 'lucide-react';
import { Brand, ThemeToggle } from '@/components/brand';
import { cn } from '@/components/ui/primitives';
import { DisplaySettings, LanguageSwitch } from '@/components/display-settings';
import { useSession } from '@/lib/supabase/client';
import { useT } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

/** Four task-based destinations, the same everywhere on the public site. */
const LINKS: { href: string; key: MessageKey }[] = [
  { href: '/find', key: 'nav.find' },
  { href: '/donate', key: 'nav.donate' },
  { href: '/how-it-works', key: 'nav.how' },
  { href: '/help', key: 'nav.help' },
];

function AccountLink({ block }: { block?: boolean }) {
  const t = useT();
  const { configured, loading, session } = useSession();
  if (!configured || loading) return null;
  const cls = cn('inline-flex min-h-11 items-center rounded px-3 text-base font-medium text-ink hover:bg-sunken', block && 'w-full');
  return session ? (
    <span className={cn('flex items-center gap-1', block && 'flex-col items-stretch')}>
      <Link href="/account/notifications" className={cls}>
        <Bell className="mr-2 h-5 w-5" aria-hidden />
        {t('nav.notifications')}
      </Link>
      <Link href="/account" className={cls}>
        {t('nav.account')}
      </Link>
    </span>
  ) : (
    <Link href="/login" className={cls}>
      {t('nav.signin')}
    </Link>
  );
}

export function SiteHeader() {
  const t = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const active = (href: string) => path === href || path.startsWith(href + '/');
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex min-h-[4.5rem] max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Brand />
        <nav aria-label={t('nav.menu.open')} className="ml-4 hidden items-center gap-1 xl:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active(l.href) ? 'page' : undefined}
              className={cn('inline-flex min-h-11 items-center rounded px-3 text-base hover:bg-sunken', active(l.href) ? 'font-bold text-ink underline decoration-2 underline-offset-8' : 'font-medium text-ink')}
            >
              {t(l.key)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <div className="hidden lg:flex lg:items-center lg:gap-1">
            <DisplaySettings compact />
            <LanguageSwitch />
            <AccountLink />
          </div>
          <Link href="/demo" className="hidden min-h-11 items-center rounded border-2 border-accent px-3 text-base font-bold text-accent hover:bg-accent-soft sm:inline-flex">
            {t('nav.demo')}
          </Link>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded border-2 border-line px-3 text-base font-bold text-ink hover:bg-sunken xl:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="site-menu"
          >
            {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            {open ? t('nav.menu.close') : t('nav.menu.open')}
          </button>
        </div>
      </div>
      {open && (
        <nav id="site-menu" aria-label={t('nav.menu.open')} className="border-t border-line bg-surface px-4 py-3 xl:hidden">
          <ul className="space-y-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={active(l.href) ? 'page' : undefined} className="flex min-h-12 items-center rounded px-3 text-lg font-medium text-ink hover:bg-sunken">
                  {t(l.key)}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/demo" className="flex min-h-12 items-center rounded px-3 text-lg font-medium text-accent hover:bg-sunken">
                {t('nav.demo')}
              </Link>
            </li>
            <li className="border-t border-line pt-2 lg:hidden">
              <AccountLink block />
            </li>
            <li className="flex flex-wrap gap-1 lg:hidden">
              <DisplaySettings />
              <LanguageSwitch />
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  const t = useT();
  const L = ({ href, children }: { href: string; children: React.ReactNode }) => (
    <Link href={href} className="block py-1.5 text-ink-2 underline-offset-2 hover:text-ink hover:underline">
      {children}
    </Link>
  );
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-base sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <p className="font-bold text-ink">MobilityRelay</p>
          <p className="mt-2 text-sm text-ink-2">{t('footer.disclaimer')}</p>
          <div className="mt-3">
            <ThemeToggle />
          </div>
        </div>
        <div>
          <p className="font-bold text-ink">Get equipment</p>
          <L href="/find">{t('nav.find')}</L>
          <L href="/map">Map of equipment</L>
          <L href="/organizations">Participating organizations</L>
          <L href="/account/requests/new">Ask for equipment</L>
        </div>
        <div>
          <p className="font-bold text-ink">Give or organize</p>
          <L href="/donate">{t('nav.donate')}</L>
          <L href="/org/register">Register an organization</L>
          <L href="/demo">{t('nav.demo')}</L>
          <L href="/demo/showcase">Judge showcase</L>
        </div>
        <div>
          <p className="font-bold text-ink">Learn and get help</p>
          <L href="/help">{t('nav.help')}</L>
          <L href="/how-it-works">{t('nav.how')}</L>
          <L href="/methodology">Methodology</L>
          <L href="/evidence">Evidence lab</L>
          <L href="/about">About</L>
          <L href="/accessibility">Accessibility</L>
          <L href="/privacy">Privacy</L>
          <L href="/terms">Terms</L>
          <L href="/contact">Contact</L>
        </div>
      </div>
    </footer>
  );
}
