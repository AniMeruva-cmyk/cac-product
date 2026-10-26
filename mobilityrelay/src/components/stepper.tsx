'use client';

import { Check } from 'lucide-react';
import { cn } from '@/components/ui/primitives';

/** Progress indicator for multi-step forms. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="mb-6 flex flex-wrap gap-x-4 gap-y-2" aria-label="Progress">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2 text-[13px]" aria-current={i === current ? 'step' : undefined}>
          <span
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded-full border text-xs font-bold',
              i < current ? 'border-accent bg-accent text-accent-ink' : i === current ? 'border-accent text-accent' : 'border-line text-ink-3',
            )}
          >
            {i < current ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
          </span>
          <span className={i === current ? 'font-medium text-ink' : 'text-ink-2'}>
            {s}
            {i < current && <span className="sr-only"> (completed)</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

export const numOrNull = (v: string): number | null => (v.trim() === '' ? null : Number(v));
export const triBool = (v: string): boolean | null => (v === 'yes' ? true : v === 'no' ? false : null);
