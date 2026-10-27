'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

export function DonateIntro() {
  const t = useT();
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:py-16">
      <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t('donate.title')}</h1>
      <p className="mt-4 max-w-2xl text-xl leading-relaxed text-ink-2">{t('donate.lead')}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/account/donations/new" className="btn-primary">{t('donate.start')}</Link>
        <Link href="/demo/donor" prefetch={false} className="btn-secondary">{t('donate.demo')}</Link>
      </div>
      <ol className="mt-14 grid gap-x-10 gap-y-8 md:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <li key={i} className="border-t-2 border-ink pt-4">
            <p className="font-mono text-base font-bold text-accent" aria-hidden>{String(i).padStart(2, '0')}</p>
            <h2 className="mt-2 text-xl font-bold text-ink">
              <span className="sr-only">{i}. </span>
              {t(`donate.s${i}.t` as MessageKey)}
            </h2>
            <p className="mt-2 text-lg text-ink-2">{t(`donate.s${i}.d` as MessageKey)}</p>
          </li>
        ))}
      </ol>
      <section className="mt-14 border-l-4 border-line pl-5" aria-labelledby="accept-h">
        <h2 id="accept-h" className="text-xl font-bold text-ink">{t('donate.accept.title')}</h2>
        <p className="mt-2 max-w-3xl text-lg text-ink-2">{t('donate.accept.body')}</p>
      </section>
    </div>
  );
}
