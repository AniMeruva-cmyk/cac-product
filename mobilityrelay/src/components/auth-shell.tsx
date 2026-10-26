'use client';

import type { ReactNode } from 'react';

/** Shared layout for sign-in, sign-up and password pages: one column, one clear task. */
export function AuthShell({ title, lead, children, footer }: { title: string; lead?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:py-16">
      <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
      {lead && <p className="mt-3 text-lg text-ink-2">{lead}</p>}
      <div className="mt-8 border-t-2 border-ink/70 pt-6">{children}</div>
      {footer && <div className="mt-8 border-t border-line pt-6 text-base text-ink-2">{footer}</div>}
    </div>
  );
}
