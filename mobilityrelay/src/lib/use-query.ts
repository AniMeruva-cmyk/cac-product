'use client';

import { useEffect, useState } from 'react';

/** Read initial URL query parameters on the client (avoids Suspense requirements for static pages). */
export function useInitialQuery(): URLSearchParams | null {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  return q;
}

/** Keep simple filter state mirrored in the URL so views can be linked and survive refresh. */
export function replaceQuery(params: Record<string, string | undefined>) {
  const u = new URL(window.location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '' || v === 'all') u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  window.history.replaceState(null, '', u.toString());
}
