'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { publicStats } from '@/lib/platform/api';
import { getClient } from '@/lib/supabase/client';

/** Real counts from the live database. Renders nothing if the service is not configured. */
export function LiveStats() {
  const [s, setS] = useState<{ verified_orgs: number; available_items: number; completed_handoffs: number } | null>(null);
  useEffect(() => {
    getClient().then((sb) => sb && publicStats(sb).then(setS).catch(() => undefined));
  }, []);
  if (!s) return null;
  return (
    <section aria-labelledby="live-h" className="border-b border-line bg-sunken">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-4 text-sm sm:px-6">
        <h2 id="live-h" className="font-bold text-ink">On the live service now</h2>
        <span><b className="text-ink">{s.verified_orgs}</b> verified organizations</span>
        <span><b className="text-ink">{s.available_items}</b> items available</span>
        <span><b className="text-ink">{s.completed_handoffs}</b> completed handoffs</span>
        <Link href="/find" className="ml-auto font-medium text-accent hover:underline">Find equipment</Link>
      </div>
    </section>
  );
}
