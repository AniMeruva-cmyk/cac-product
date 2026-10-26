'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Save-and-resume for multi-step forms. The draft lives only in this browser
 * (localStorage), is never sent anywhere until the person submits, and is
 * cleared after a successful submission or when they choose to start over.
 */
export function useDraft<T extends object>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [restored, setRestored] = useState(false);
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as { v: T; at: string };
        if (parsed && typeof parsed === 'object' && parsed.v) {
          setValue({ ...initial, ...parsed.v });
          setRestored(true);
        }
      }
    } catch {
      /* ignore corrupt drafts */
    }
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(key, JSON.stringify({ v: value, at: new Date().toISOString() }));
    } catch {
      /* storage full or blocked: the form still works, it just won't resume */
    }
  }, [key, value]);
  const clear = () => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    setValue(initial);
    setRestored(false);
  };
  return { value, setValue, restored, clear };
}
