'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';

export default function NotFound() {
  const t = useT();
  return (
    <main id="main" className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-3xl font-bold">{t('nf.title')}</h1>
      <p className="mt-2 text-lg text-ink-2">{t('nf.body')}</p>
      <Link href="/" className="link mt-6 inline-block text-lg">
        {t('nf.home')}
      </Link>
    </main>
  );
}
