'use client';

import { cn } from '@/components/ui/primitives';

/** Quiet progress indicator for multi-step forms: "Step 2 of 5: Size and fit" over a segmented bar. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className="mb-8">
      <p className="text-base text-ink-2">
        Step {current + 1} of {steps.length}: <span className="font-bold text-ink">{steps[current]}</span>
      </p>
      <ol className="mt-2 flex gap-1" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s} className="flex-1" aria-current={i === current ? 'step' : undefined}>
            <span className={cn('block h-1.5 rounded-full', i <= current ? 'bg-accent' : 'bg-line')} aria-hidden />
            <span className="sr-only">
              {s}
              {i < current ? ' (completed)' : i === current ? ' (current step)' : ''}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const numOrNull = (v: string): number | null => (v.trim() === '' ? null : Number(v));
export const triBool = (v: string): boolean | null => (v === 'yes' ? true : v === 'no' ? false : null);
