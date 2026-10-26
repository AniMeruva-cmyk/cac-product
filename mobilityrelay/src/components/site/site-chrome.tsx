import Link from 'next/link';
import { Brand, ThemeToggle } from '@/components/brand';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Brand />
        <nav aria-label="Site" className="ml-auto flex items-center gap-1 text-sm">
          <Link href="/#how" className="hidden rounded px-3 py-2 text-ink-2 hover:bg-sunken hover:text-ink md:inline-block">
            How matching works
          </Link>
          <Link href="/#evidence" className="hidden rounded px-3 py-2 text-ink-2 hover:bg-sunken hover:text-ink md:inline-block">
            Evidence
          </Link>
          <Link href="/methodology" className="hidden rounded px-3 py-2 text-ink-2 hover:bg-sunken hover:text-ink sm:inline-block">
            Methodology
          </Link>
          <Link href="/dashboard" className="ml-2 inline-flex h-9 items-center rounded bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent/90">
            Explore live demo
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-[13px] text-ink-2 sm:px-6">
        <span>MobilityRelay · a 2026 Congressional App Challenge entry.</span>
        <span>All data shown is synthetic. Charlotte Mobility Exchange is a fictional demo organization.</span>
        <span className="ml-auto flex items-center gap-3">
          <Link href="/methodology" className="hover:text-ink">
            Methodology
          </Link>
          <Link href="/login" className="hover:text-ink">
            Coordinator sign in
          </Link>
          <ThemeToggle />
        </span>
      </div>
    </footer>
  );
}
