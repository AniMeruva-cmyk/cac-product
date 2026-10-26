'use client';

import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Input } from '@/components/ui/primitives';

/** Password field with a labelled show/hide button. Paste and password managers always work. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>>(function PasswordInput(props, ref) {
  const [show, setShow] = useState(false);
  return (
    <div className="flex gap-2">
      <Input ref={ref} type={show ? 'text' : 'password'} {...props} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-pressed={show}
        aria-controls={props.id}
        className="min-h-11 shrink-0 rounded border-2 border-line bg-surface px-3 text-base font-medium text-ink hover:bg-sunken"
      >
        {show ? 'Hide' : 'Show'}
        <span className="sr-only"> password</span>
      </button>
    </div>
  );
});
