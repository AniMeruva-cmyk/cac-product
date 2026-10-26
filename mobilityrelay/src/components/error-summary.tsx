'use client';

import { useEffect, useRef } from 'react';
import { useTf } from '@/lib/i18n';

/** GOV.UK-style error summary: announced, focused, and each item links to its field. */
export function ErrorSummary({ errors, labels }: { errors: Record<string, string>; labels?: Record<string, string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const tf = useTf();
  const keys = Object.keys(errors);
  useEffect(() => {
    if (keys.length) ref.current?.focus();
  }, [keys.length]);
  if (!keys.length) return null;
  return (
    <div ref={ref} tabIndex={-1} role="alert" aria-labelledby="err-sum-h" className="mb-6 border-l-4 border-danger bg-danger-soft/50 px-5 py-4">
      <h2 id="err-sum-h" className="text-xl font-bold text-ink">
        {keys.length === 1 ? tf('errors.check.one') : tf('errors.check.many', { n: keys.length })}
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-lg">
        {keys.map((k) => (
          <li key={k}>
            <a href={`#${labels?.[k] ?? k}`} className="font-bold text-danger underline underline-offset-2">
              {errors[k]}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
