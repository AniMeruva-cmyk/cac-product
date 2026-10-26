'use client';

import { useEffect, useState } from 'react';
import { getClient, signPhotos } from '@/lib/supabase/client';

/** Signed URL for a private photo, or null while loading / when the viewer may not see it. */
export function usePhotoSrc(path: string | undefined): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    if (!path) return;
    getClient().then((sb) => sb && signPhotos(sb, [path]).then((m) => !off && setSrc(m[path] ?? null)));
    return () => {
      off = true;
    };
  }, [path]);
  return path ? src : null;
}
