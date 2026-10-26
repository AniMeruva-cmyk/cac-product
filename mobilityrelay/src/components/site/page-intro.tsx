'use client';

import { useT } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

/** Translated page heading and lead for server-rendered pages. */
export function PageIntro({ title, lead }: { title: MessageKey; lead?: MessageKey }) {
  const t = useT();
  return (
    <header className="border-b border-line pb-6">
      <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t(title)}</h1>
      {lead && <p className="mt-3 max-w-2xl text-lg text-ink-2">{t(lead)}</p>}
    </header>
  );
}
