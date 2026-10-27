'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import type { GroupedBars as Bars } from './charts';

/**
 * The chart library is large; load it after the page is interactive. The
 * reserved height prevents layout shift, and every chart's numbers are also
 * shown as text or a table, so nothing is lost while it loads (or if it fails).
 */
const Dyn = dynamic(() => import('./charts').then((m) => m.GroupedBars), { ssr: false, loading: () => null });

export function GroupedBars(props: ComponentProps<typeof Bars>) {
  return (
    <div style={{ minHeight: props.height ?? 240 }}>
      <Dyn {...props} />
    </div>
  );
}
export { SERIES } from './chart-series';
