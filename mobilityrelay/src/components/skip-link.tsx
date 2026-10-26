'use client';

import { useT } from '@/lib/i18n';

export function SkipLink() {
  const t = useT();
  return (
    <a href="#main" className="sr-only-focusable fixed left-3 top-3 z-[70] rounded bg-surface px-4 py-3 text-base font-bold text-ink shadow-pop">
      {t('nav.skip')}
    </a>
  );
}
