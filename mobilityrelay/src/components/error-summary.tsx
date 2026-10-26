'use client';

import { useEffect, useRef } from 'react';

/** GOV.UK-style error summary: announced, focused, and each item links to its field. */
export function ErrorSummary({ errors, labels }: { errors: Record<string, string>; labels?: Record<string, string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const keys = Object.keys(errors);
  useEffect(() => {
    if (keys.length) ref.current?.focus();
  }, [keys.length]);
  if (!keys.length) return null;
  return (
    <div ref={ref} tabIndex={-1} role="alert" aria-labelledby="err-sum-h" className="mb-5 rounded-md border-2 border-danger bg-danger-soft p-4">
      <h2 id="err-sum-h" className="text-lg font-bold text-danger">
        Please check {keys.length === 1 ? 'this answer' : `these ${keys.length} answers`}
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
        {keys.map((k) => (
          <li key={k}>
            <a href={`#${labels?.[k] ?? k}`} className="font-medium text-danger underline">
              {errors[k]}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
