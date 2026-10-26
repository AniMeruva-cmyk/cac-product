'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, ClipboardCheck, HandHeart, Search, UserCheck } from 'lucide-react';
import { HeroBoard } from '@/components/site/hero-board';
import { EvidencePreview } from '@/components/site/evidence-preview';
import { LiveStats } from '@/components/site/live-stats';
import { useT } from '@/lib/i18n';

const primary = 'inline-flex min-h-14 items-center justify-center gap-2 rounded-md bg-accent px-6 text-lg font-bold text-accent-ink hover:bg-accent/90';
const secondary = 'inline-flex min-h-14 items-center justify-center gap-2 rounded-md border-2 border-ink bg-surface px-6 text-lg font-bold text-ink hover:bg-sunken';

export function Home() {
  const t = useT();
  return (
    <>
      <section aria-labelledby="hero-h" className="border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <p className="text-base font-bold text-accent">{t('home.kicker')}</p>
          <h1 id="hero-h" className="mt-3 max-w-3xl text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
            {t('home.title')}
          </h1>
          <p className="mt-5 max-w-2xl text-xl leading-relaxed text-ink-2">{t('home.lead')}</p>
          <div className="mt-8 grid max-w-3xl gap-3 sm:grid-cols-2">
            <Link href="/find" className={primary}>
              <Search className="h-6 w-6" aria-hidden />
              {t('home.cta.find')}
            </Link>
            <Link href="/donate" className={primary}>
              <HandHeart className="h-6 w-6" aria-hidden />
              {t('home.cta.donate')}
            </Link>
          </div>
          <Link href="/demo/showcase" className={`${secondary} mt-3 w-full max-w-3xl`}>
            {t('home.cta.demo')}
            <ArrowRight className="h-5 w-5" aria-hidden />
          </Link>
          <p className="mt-5 max-w-3xl rounded-md border border-line bg-surface p-4 text-base text-ink-2">{t('home.pilot')}</p>
        </div>
      </section>

      <LiveStats />

      <section aria-labelledby="compare-h" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="compare-h" className="text-3xl font-bold tracking-tight text-ink">
            {t('home.compare.title')}
          </h2>
          <p className="mt-3 max-w-2xl text-lg text-ink-2">{t('home.compare.lead')}</p>
          <div className="mt-6">
            <HeroBoard />
          </div>
        </div>
      </section>

      <section aria-labelledby="steps-h" className="border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="steps-h" className="text-3xl font-bold tracking-tight text-ink">
            {t('home.steps.title')}
          </h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {(
              [
                [HandHeart, 'home.step1.t', 'home.step1.d'],
                [ClipboardCheck, 'home.step2.t', 'home.step2.d'],
                [Search, 'home.step3.t', 'home.step3.d'],
                [UserCheck, 'home.step4.t', 'home.step4.d'],
              ] as const
            ).map(([Icon, tk, dk], i) => (
              <li key={tk} className="rounded-md border border-line bg-surface p-5">
                <p className="flex items-center gap-3 text-lg font-bold text-ink">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent" aria-hidden>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="sr-only">Step {i + 1}: </span>
                    {t(tk)}
                  </span>
                </p>
                <p className="mt-3 text-base text-ink-2">{t(dk)}</p>
              </li>
            ))}
          </ol>
          <Link href="/how-it-works" className="link mt-6 inline-flex min-h-11 items-center gap-1 text-lg">
            {t('nav.how')}
            <ArrowRight className="h-5 w-5" aria-hidden />
          </Link>
        </div>
      </section>

      <section aria-labelledby="safety-h" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="safety-h" className="text-3xl font-bold tracking-tight text-ink">
            {t('home.safety.title')}
          </h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {(['home.safety.1', 'home.safety.2', 'home.safety.3', 'home.safety.4'] as const).map((k) => (
              <li key={k} className="flex gap-3 text-lg text-ink">
                <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-accent" aria-hidden />
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="ev-h" className="border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 id="ev-h" className="text-3xl font-bold tracking-tight text-ink">
              {t('home.evidence.title')}
            </h2>
            <p className="mt-3 text-lg text-ink-2">{t('home.evidence.lead')}</p>
            <Link href="/evidence" className="link mt-4 inline-flex min-h-11 items-center gap-1 text-lg">
              {t('home.evidence.link')}
              <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          </div>
          <EvidencePreview />
        </div>
      </section>

      <section aria-labelledby="proj-h" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="proj-h" className="text-2xl font-bold text-ink">
            {t('home.project.title')}
          </h2>
          <p className="mt-3 max-w-3xl text-lg text-ink-2">{t('home.project.d')}</p>
          <div className="mt-3 flex flex-wrap gap-x-6">
            <Link href="/about" className="link inline-flex min-h-11 items-center text-lg">
              {t('home.project.link')}
            </Link>
            <Link href="/methodology" className="link inline-flex min-h-11 items-center text-lg">
              Methodology
            </Link>
            <Link href="/architecture" className="link inline-flex min-h-11 items-center text-lg">
              Architecture
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="next-h">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="next-h" className="text-2xl font-bold text-ink">
            {t('home.next.title')}
          </h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Link href="/find" className={primary}>
              {t('home.cta.find')}
            </Link>
            <Link href="/donate" className={primary}>
              {t('home.cta.donate')}
            </Link>
            <Link href="/help" className={secondary}>
              {t('nav.help')}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
