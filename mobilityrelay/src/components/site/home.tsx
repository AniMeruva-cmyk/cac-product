'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HeroBoard } from '@/components/site/hero-board';
import { EvidencePreview } from '@/components/site/evidence-preview';
import { LiveStats } from '@/components/site/live-stats';
import { useT } from '@/lib/i18n';

const primary = 'btn-primary';
const secondary = 'btn-secondary';
const section = 'mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20';
const h2 = 'text-3xl font-bold tracking-tight text-ink';

export function Home() {
  const t = useT();
  return (
    <>
      <section aria-labelledby="hero-h">
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6 lg:pb-16 lg:pt-20">
          <p className="text-base font-bold text-accent">{t('home.kicker')}</p>
          <h1 id="hero-h" className="mt-4 max-w-3xl text-4xl font-extrabold tracking-tight text-ink sm:text-5xl sm:leading-[1.05]">
            {t('home.title')}
          </h1>
          <p className="mt-6 max-w-[38rem] text-xl leading-relaxed text-ink-2">{t('home.lead')}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/find" className={primary}>
              {t('home.cta.find')}
            </Link>
            <Link href="/donate" className={secondary}>
              {t('home.cta.donate')}
            </Link>
          </div>
          <Link href="/demo/showcase" prefetch={false} className="link mt-6 inline-flex min-h-12 items-center gap-1.5 text-lg">
            {t('home.cta.demo')}
            <ArrowRight className="h-5 w-5" aria-hidden />
          </Link>
          <p className="mt-6 max-w-[38rem] border-l-4 border-line pl-4 text-base text-ink-2">{t('home.pilot')}</p>
        </div>
      </section>

      <section aria-labelledby="compare-h" className="border-y border-line bg-surface">
        <div className={section}>
          <div className="max-w-2xl">
            <h2 id="compare-h" className={h2}>
              {t('home.compare.title')}
            </h2>
            <p className="mt-3 text-lg text-ink-2">{t('home.compare.lead')}</p>
          </div>
          <div className="mt-10">
            <HeroBoard />
          </div>
        </div>
      </section>

      <LiveStats />

      <section aria-labelledby="steps-h">
        <div className={section}>
          <h2 id="steps-h" className={h2}>
            {t('home.steps.title')}
          </h2>
          <ol className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['home.step1.t', 'home.step1.d'],
                ['home.step2.t', 'home.step2.d'],
                ['home.step3.t', 'home.step3.d'],
                ['home.step4.t', 'home.step4.d'],
              ] as const
            ).map(([tk, dk], i) => (
              <li key={tk} className="border-t-2 border-ink pt-4">
                <p className="font-mono text-base font-bold text-accent tabular" aria-hidden>
                  {String(i + 1).padStart(2, '0')}
                </p>
                <p className="mt-2 text-lg font-bold text-ink">
                  <span className="sr-only">Step {i + 1}: </span>
                  {t(tk)}
                </p>
                <p className="mt-2 text-base text-ink-2">{t(dk)}</p>
              </li>
            ))}
          </ol>
          <Link href="/how-it-works" className="link mt-8 inline-flex min-h-12 items-center gap-1.5 text-lg">
            {t('nav.how')}
            <ArrowRight className="h-5 w-5" aria-hidden />
          </Link>
        </div>
      </section>

      <section aria-labelledby="safety-h" className="border-t border-line">
        <div className={`${section} grid gap-8 lg:grid-cols-[1fr_2fr]`}>
          <h2 id="safety-h" className={h2}>
            {t('home.safety.title')}
          </h2>
          <ul className="divide-y divide-line border-y border-line">
            {(['home.safety.1', 'home.safety.2', 'home.safety.3', 'home.safety.4'] as const).map((k) => (
              <li key={k} className="py-4 text-lg text-ink">
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="ev-h" className="border-t border-line">
        <div className={`${section} grid gap-10 lg:grid-cols-2`}>
          <div>
            <h2 id="ev-h" className={h2}>
              {t('home.evidence.title')}
            </h2>
            <p className="mt-3 text-lg text-ink-2">{t('home.evidence.lead')}</p>
            <Link href="/evidence" className="link mt-4 inline-flex min-h-12 items-center gap-1.5 text-lg">
              {t('home.evidence.link')}
              <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          </div>
          <EvidencePreview />
        </div>
      </section>

      <section aria-labelledby="proj-h" className="border-t border-line bg-surface">
        <div className={section}>
          <h2 id="proj-h" className="text-2xl font-bold text-ink">
            {t('home.project.title')}
          </h2>
          <p className="mt-3 max-w-3xl text-lg text-ink-2">{t('home.project.d')}</p>
          <div className="mt-4 flex flex-wrap gap-x-8">
            <Link href="/about" className="link inline-flex min-h-12 items-center text-lg">
              {t('home.project.link')}
            </Link>
            <Link href="/methodology" className="link inline-flex min-h-12 items-center text-lg">
              Methodology
            </Link>
            <Link href="/help" className="link inline-flex min-h-12 items-center text-lg">
              {t('nav.help')}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
