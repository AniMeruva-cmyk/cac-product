'use client';

import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useToast } from '@/components/ui/toast';
import type { Command, CommandResult } from '@/lib/domain/commands';
import type { Snapshot } from '@/lib/domain/types';
import type { DataStore } from './store';
import { getSupabaseConfig } from '@/lib/supabase/config';

export interface WorkspaceUser {
  email: string;
  role: 'coordinator' | 'admin';
}

interface WorkspaceApi {
  ready: boolean;
  error: string | null;
  snapshot: Snapshot | null;
  mode: 'demo' | 'supabase';
  user: WorkspaceUser | null;
  /** Current time, refreshed every minute (waiting-day counts and expirations use it). */
  now: Date;
  /** Apply a command. Shows a success or error toast; returns null on failure. */
  run: (cmd: Command, opts?: { undo?: Command; silent?: boolean }) => Promise<CommandResult | null>;
  resetDemo: () => Promise<void>;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<WorkspaceApi | null>(null);

export function WorkspaceProvider({ children, mode: requestedMode }: { children: ReactNode; mode: 'demo' | 'org' }) {
  const toast = useToast();
  const storeRef = useRef<DataStore | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'demo' | 'supabase'>('demo');
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [now, setNow] = useState(() => new Date());
  const signOutRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        let store: DataStore | null = null;
        if (requestedMode === 'org') {
          // Real organization workspace: Supabase only, never demo data.
          const cfg = getSupabaseConfig();
          if (!cfg) throw new Error('NOT_CONFIGURED');
          const { connectSupabaseStore } = await import('./supabase-store');
          const conn = await connectSupabaseStore(cfg);
          if (!conn) throw new Error('SIGN_IN_REQUIRED');
          store = conn.store;
          if (!cancelled) {
            setMode('supabase');
            setUser(conn.user);
          }
          signOutRef.current = conn.signOut;
        } else {
          // Judge demo: fictional data in this browser only. Never touches Supabase.
          // Loaded on demand: the command layer (validation schemas) is large and
          // is not needed to paint the page shell.
          const { DemoStore } = await import('./demo-store');
          store = new DemoStore(window.localStorage);
        }
        storeRef.current = store;
        const s = await store.load();
        // Render the whole workspace as a transition: React then renders it in
        // small slices and keeps the page responsive, instead of one long task
        // (the loading view stays up until it is ready).
        if (!cancelled) startTransition(() => setSnapshot(s));
        unsub = store.subscribe?.(async () => {
          const fresh = await store!.load();
          setSnapshot(fresh);
        });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load data');
      }
    })();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [requestedMode]);

  const run = useCallback<WorkspaceApi['run']>(
    async (cmd, opts) => {
      const store = storeRef.current;
      if (!store) return null;
      try {
        const res = await store.dispatch(cmd);
        setSnapshot(res.snapshot);
        setNow(new Date());
        if (!opts?.silent) {
          const undo = opts?.undo;
          toast.success(
            res.message,
            undo
              ? {
                  label: 'Undo',
                  onClick: async () => {
                    try {
                      const u = await store.dispatch(undo);
                      setSnapshot(u.snapshot);
                      toast.success('Undone.');
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : 'Could not undo');
                    }
                  },
                }
              : undefined,
          );
        }
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Something went wrong'; // DomainError extends Error
        toast.error(msg);
        // Re-sync in case another tab or coordinator changed the data.
        try {
          setSnapshot(await store.load());
        } catch {
          /* ignore */
        }
        return null;
      }
    },
    [toast],
  );

  const resetDemo = useCallback(async () => {
    const store = storeRef.current;
    if (!store?.reset) return;
    const s = await store.reset();
    setSnapshot(s);
    toast.success('Demo data reset to the original synthetic dataset.');
  }, [toast]);

  const reload = useCallback(async () => {
    const store = storeRef.current;
    if (store) setSnapshot(await store.load());
  }, []);

  const api = useMemo<WorkspaceApi>(
    () => ({ ready: !!snapshot, error, snapshot, mode, user, now, run, resetDemo, reload, signOut: () => signOutRef.current() }),
    [snapshot, error, mode, user, now, run, resetDemo, reload],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useWorkspace(): WorkspaceApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useWorkspace outside WorkspaceProvider');
  return c;
}
