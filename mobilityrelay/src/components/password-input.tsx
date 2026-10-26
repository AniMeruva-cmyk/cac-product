'use client';

import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Input } from '@/components/ui/primitives';
import { useT } from '@/lib/i18n';

/** Password field with a labelled show/hide button. Paste and password managers always work. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>>(function PasswordInput(props, ref) {
  const [show, setShow] = useState(false);
  const t = useT();
  return (
    <div className="flex gap-2">
      <Input ref={ref} type={show ? 'text' : 'password'} {...props} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-pressed={show}
        aria-controls={props.id}
        className="min-h-12 shrink-0 rounded border-2 border-ink/25 bg-surface px-4 text-base font-bold text-ink hover:bg-sunken"
      >
        {show ? t('pw.hide') : t('pw.show')}
        <span className="sr-only"> {t('pw.sr')}</span>
      </button>
    </div>
  );
});
