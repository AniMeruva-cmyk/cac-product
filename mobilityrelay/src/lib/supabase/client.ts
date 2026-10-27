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

let publicClient: SupabaseClient | null = null;

/**
 * Anonymous client for public reads (equipment search). It never carries the
 * user's session, so an expired or revoked sign-in can never break public
 * search; it sees exactly what any visitor sees.
 */
export async function getPublicClient(): Promise<SupabaseClient | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  if (!publicClient) {
    const { createClient } = await import('@supabase/supabase-js');
    publicClient = createClient(cfg.url, cfg.anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'mr-public' } });
  }
  return publicClient;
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

/**
 * Photos live in a private bucket (migration 0005). Storage policies decide who
 * may read each one; readable photos get a short-lived signed URL. Signed URLs
 * are cached until shortly before they expire, and lookups made in the same
 * tick are batched into one request.
 */
const PHOTO_BUCKET = 'equipment-photos';
/**
 * Signed-URL lifetime. A signed URL is a bearer token: Supabase Storage checks
 * only its signature and expiry, not the photo's current visibility (verified
 * against the real Storage API in tests/stack/storage.test.ts). Withdrawing or
 * rejecting an item therefore stops NEW links at once, while a link already
 * issued keeps working until it expires. 10 minutes bounds that window; pages
 * re-sign automatically before expiry.
 */
export const SIGN_SECONDS = 600;
const photoCache = new Map<string, { url: string | null; exp: number }>();
let batch: { sb: SupabaseClient; paths: Set<string>; waiters: (() => void)[] } | null = null;

export async function signPhotos(sb: SupabaseClient, paths: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const missing = paths.filter((p) => !((photoCache.get(p)?.exp ?? 0) > now));
  if (missing.length) {
    if (!batch) {
      const b = { sb, paths: new Set<string>(), waiters: [] as (() => void)[] };
      batch = b;
      queueMicrotask(async () => {
        batch = null;
        const list = [...b.paths];
        const exp = Date.now() + (SIGN_SECONDS - 120) * 1000;
        for (let i = 0; i < list.length; i += 100) {
          const chunk = list.slice(i, i + 100);
          const { data } = await b.sb.storage.from(PHOTO_BUCKET).createSignedUrls(chunk, SIGN_SECONDS);
          const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
          // Not readable (private item) or failed: cache the miss briefly so it is retried later.
          for (const p of chunk) photoCache.set(p, { url: byPath.get(p) ?? null, exp: byPath.get(p) ? exp : Date.now() + 30_000 });
        }
        b.waiters.forEach((w) => w());
      });
    }
    const b = batch!;
    missing.forEach((p) => b.paths.add(p));
    await new Promise<void>((res) => b.waiters.push(res));
  }
  const out: Record<string, string> = {};
  for (const p of paths) {
    const u = photoCache.get(p)?.url;
    if (u) out[p] = u;
  }
  return out;
}
