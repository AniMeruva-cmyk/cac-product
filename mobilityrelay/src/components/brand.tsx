'use client';

import Link from 'next/link';

/** Wordmark: a relay baton/arrow forming a wheel, drawn as a simple geometric mark. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" width="26" height="26" aria-hidden className={className}>
      <rect x="1" y="1" width="26" height="26" rx="7" fill="rgb(var(--accent))" />
      <circle cx="11" cy="17" r="5.2" fill="none" stroke="rgb(var(--accent-ink))" strokeWidth="2.2" />
      <path d="M13.5 8.5h7.5M21 8.5l-3-3M21 8.5l-3 3" fill="none" stroke="rgb(var(--accent-ink))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="11" cy="17" r="1.4" fill="rgb(var(--accent-ink))" />
    </svg>
  );
}

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 rounded text-lg font-extrabold tracking-tight text-ink" aria-label="MobilityRelay home">
      <Logo />
      <span className="text-lg min-[360px]:text-xl">MobilityRelay</span>
    </Link>
  );
}

export function ThemeToggle() {
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center rounded px-2 text-sm text-ink-2 hover:bg-sunken hover:text-ink"
      onClick={() => {
        const root = document.documentElement;
        const cur = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        const next = cur === 'dark' ? 'light' : 'dark';
        root.dataset.theme = next;
        try {
          localStorage.setItem('mr-theme', next);
        } catch {
          /* ignore */
        }
      }}
    >
      Switch theme
    </button>
  );
}
