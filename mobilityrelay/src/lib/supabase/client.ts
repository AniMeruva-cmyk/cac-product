'use client';

import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { getSupabaseConfig } from './config';

let client: SupabaseClient | null = null;

/** Browser Supabase client (anon key + the user's session). Null when not configured. */
export async function getClient(): Promise<SupabaseClient | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  if (!client) {
    const { getSupabaseClient } = await import('@/lib/data/supabase-store');
    client = getSupabaseClient(cfg);
  }
  return client;
}

export interface SessionState {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  sb: SupabaseClient | null;
}

/** Current auth session; re-renders on sign-in / sign-out. */
export function useSession(): SessionState {
  const configured = !!getSupabaseConfig();
  const [st, setSt] = useState<SessionState>({ configured, loading: configured, session: null, sb: null });
  useEffect(() => {
    if (!configured) return;
    let unsub: (() => void) | undefined;
    getClient().then(async (sb) => {
      if (!sb) return;
      const { data } = await sb.auth.getSession();
      setSt({ configured, loading: false, session: data.session, sb });
      const sub = sb.auth.onAuthStateChange((_e, session) => setSt({ configured, loading: false, session, sb }));
      unsub = () => sub.data.subscription.unsubscribe();
    });
    return () => unsub?.();
  }, [configured]);
  return st;
}

/** Call a Supabase RPC and throw a readable Error on failure. */
export async function rpc<T = unknown>(sb: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(friendly(error.message));
  return data as T;
}

export function friendly(msg: string): string {
  if (/JWT|not authorized|permission denied/i.test(msg)) return 'You do not have permission to do that. Try signing in again.';
  if (/violates check constraint/i.test(msg)) return 'One of the values is outside the allowed range.';
  if (/invalid input value for enum/i.test(msg)) return 'One of the selected options is not valid.';
  return msg;
}

export function photoUrl(path: string): string {
  const cfg = getSupabaseConfig();
  return cfg ? `${cfg.url}/storage/v1/object/public/equipment-photos/${path}` : '';
}
