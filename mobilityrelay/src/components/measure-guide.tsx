'use client';

import { useT } from '@/lib/i18n';

/**
 * Simple measuring guide. The picture is decorative; the same instructions are
 * given as text, so nothing depends on seeing the image.
 */
export function MeasureGuide({ kind }: { kind: 'seat' | 'walker' | 'doorway' }) {
  const t = useT();
  const box = 'border-l-4 border-accent bg-accent-soft/40 px-5 py-4 text-lg text-ink';
  if (kind === 'seat')
    return (
      <figure className={`flex flex-wrap items-center gap-5 ${box}`}>
        <svg viewBox="0 0 160 110" width="160" height="110" aria-hidden className="shrink-0 text-ink">
          <rect x="30" y="40" width="80" height="12" rx="3" fill="currentColor" opacity="0.15" stroke="currentColor" />
          <rect x="100" y="10" width="10" height="42" rx="3" fill="currentColor" opacity="0.15" stroke="currentColor" />
          <circle cx="45" cy="80" r="22" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="105" cy="92" r="9" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M30 32h70" stroke="rgb(var(--accent))" strokeWidth="3" markerEnd="url(#mg-a)" markerStart="url(#mg-a)" />
          <defs><marker id="mg-a" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L6 3L0 6z" fill="rgb(var(--accent))" /></marker></defs>
          <text x="36" y="26" fontSize="11" fill="currentColor">{t('measure.label.depth')}</text>
        </svg>
        <figcaption className="max-w-xl space-y-1">
          <p><b>{t('measure.seat.width')}</b> {t('measure.seat.width.d')}</p>
          <p><b>{t('measure.seat.depth')}</b> {t('measure.seat.depth.d')}</p>
          <p className="text-ink-2">{t('measure.unsure')}</p>
        </figcaption>
      </figure>
    );
  if (kind === 'walker')
    return (
      <div className={box}>
        <p><b>{t('measure.handle')}</b> {t('measure.handle.d')}</p>
        <p className="mt-1 text-ink-2">{t('measure.unsure')}</p>
      </div>
    );
  return (
    <div className={box}>
      <p><b>{t('measure.doorway')}</b> {t('measure.doorway.d')}</p>
    </div>
  );
}
