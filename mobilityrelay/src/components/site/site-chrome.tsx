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
      {/* Two rows on wide screens (utilities, then tasks) so long Spanish labels and
          extra-large text wrap gracefully instead of overflowing; one row plus a menu below lg. */}
      <div className="mx-auto flex min-h-[4.5rem] max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:px-6">
        <Brand />
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          <div className="hidden lg:flex lg:flex-wrap lg:items-center lg:gap-1">
            <DisplaySettings compact />
            <LanguageSwitch />
            <AccountLink />
          </div>
          <Link href="/demo" prefetch={false} className="hidden min-h-11 items-center whitespace-nowrap rounded border-2 border-accent px-3 text-base font-bold text-accent hover:bg-accent-soft sm:inline-flex">
            {t('nav.demo')}
          </Link>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded border-2 border-line px-3 text-base font-bold text-ink hover:bg-sunken lg:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="site-menu"
          >
            {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            {/* On the narrowest phones the icon carries the label visually so brand and menu fit one row. */}
            <span className="max-[359px]:sr-only">{open ? t('nav.menu.close') : t('nav.menu.open')}</span>
          </button>
        </div>
      </div>
      <nav aria-label={t('nav.menu.open')} className="hidden border-t border-line lg:block">
        <ul className="mx-auto flex max-w-6xl flex-wrap gap-x-2 px-4 sm:px-6">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active(l.href) ? 'page' : undefined}
                className={cn(
                  '-mb-px inline-flex min-h-12 items-center border-b-4 px-3 text-base hover:bg-sunken',
                  active(l.href) ? 'border-accent font-bold text-ink' : 'border-transparent font-medium text-ink',
                )}
              >
                {t(l.key)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {open && (
        <nav id="site-menu" aria-label={t('nav.menu.open')} className="border-t border-line bg-surface px-4 py-3 lg:hidden">
          <ul className="space-y-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={active(l.href) ? 'page' : undefined} className="flex min-h-12 items-center rounded px-3 text-lg font-medium text-ink hover:bg-sunken">
                  {t(l.key)}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/demo" prefetch={false} className="flex min-h-12 items-center rounded px-3 text-lg font-medium text-accent hover:bg-sunken">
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

function L({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} prefetch={href.startsWith("/demo") ? false : undefined} className="flex min-h-11 items-center text-ink-2 underline-offset-2 hover:text-ink hover:underline">
      {children}
    </Link>
  );
}

export function SiteFooter() {
  const t = useT();
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-base sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <p className="font-bold text-ink">MobilityRelay</p>
          <p className="mt-2 text-base text-ink-2">{t('footer.disclaimer')}</p>
          <div className="mt-3">
            <ThemeToggle />
          </div>
        </div>
        <div>
          <p className="font-bold text-ink">{t('foot.get')}</p>
          <L href="/find">{t('nav.find')}</L>
          <L href="/map">{t('foot.map')}</L>
          <L href="/organizations">{t('foot.orgs')}</L>
          <L href="/account/requests/new">{t('foot.ask')}</L>
        </div>
        <div>
          <p className="font-bold text-ink">{t('foot.give')}</p>
          <L href="/donate">{t('nav.donate')}</L>
          <L href="/org/register">{t('foot.register')}</L>
          <L href="/demo">{t('nav.demo')}</L>
          <L href="/demo/showcase">{t('foot.showcase')}</L>
        </div>
        <div>
          <p className="font-bold text-ink">{t('foot.learn')}</p>
          <L href="/help">{t('nav.help')}</L>
          <L href="/how-it-works">{t('nav.how')}</L>
          <L href="/methodology">{t('foot.methodology')}</L>
          <L href="/evidence">{t('foot.evidence')}</L>
          <L href="/about">{t('foot.about')}</L>
          <L href="/accessibility">{t('foot.a11y')}</L>
          <L href="/privacy">{t('foot.privacy')}</L>
          <L href="/terms">{t('foot.terms')}</L>
          <L href="/contact">{t('foot.contact')}</L>
        </div>
      </div>
    </footer>
  );
}
