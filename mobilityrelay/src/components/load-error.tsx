'use client';

import { Button } from '@/components/ui/primitives';
import { useT } from '@/lib/i18n';

/** Explicit, retryable error state for data that failed to load (never shown as "empty"). */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="border-l-4 border-danger bg-danger-soft/40 px-5 py-4">
      <p className="text-lg font-bold text-ink">{t('state.offline.title.generic')}</p>
      <p className="mt-1 text-base text-ink">{t('state.offline.body.generic')}</p>
      <Button variant="primary" className="mt-3" onClick={onRetry}>{t('state.retry')}</Button>
    </div>
  );
}
