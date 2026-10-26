'use client';

import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from './primitives';

interface Toast {
  id: number;
  kind: 'success' | 'error';
  message: string;
  action?: { label: string; onClick: () => void };
}

interface ToastApi {
  success: (message: string, action?: Toast['action']) => void;
  error: (message: string) => void;
}

const Ctx = createContext<ToastApi | null>(null);

/**
 * Toast notifications. Messages are also written to polite/assertive live
 * regions so screen-reader users hear the outcome of every action.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [live, setLive] = useState({ polite: '', assertive: '' });
  const n = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = ++n.current;
      setToasts((xs) => [...xs.slice(-3), { ...t, id }]);
      setLive((l) => (t.kind === 'error' ? { ...l, assertive: t.message } : { ...l, polite: t.message }));
      setTimeout(() => dismiss(id), t.action ? 9000 : t.kind === 'error' ? 8000 : 5000);
    },
    [dismiss],
  );
  const api = useMemo<ToastApi>(
    () => ({ success: (message, action) => push({ kind: 'success', message, action }), error: (message) => push({ kind: 'error', message }) }),
    [push],
  );
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="sr-only" aria-live="polite" role="status">
        {live.polite}
      </div>
      <div className="sr-only" aria-live="assertive" role="alert">
        {live.assertive}
      </div>
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(420px,calc(100vw-32px))] flex-col gap-2" role="region" aria-label="Notifications">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-md border bg-surface px-4 py-3 text-sm shadow-pop',
              t.kind === 'error' ? 'border-danger/40' : 'border-line',
            )}
          >
            {t.kind === 'error' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />}
            <p className="min-w-0 flex-1 text-ink">{t.message}</p>
            {t.action && (
              <button
                type="button"
                className="shrink-0 rounded px-1.5 text-[13px] font-bold text-accent hover:underline"
                onClick={() => {
                  t.action!.onClick();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            <button type="button" className="shrink-0 rounded p-0.5 text-ink-3 hover:text-ink" onClick={() => dismiss(t.id)} aria-label="Dismiss notification">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast outside ToastProvider');
  return c;
}
