/**
 * Supabase configuration. Only the project URL and the ANON (public) key are
 * ever read here; both are designed to be public and are safe only because
 * every table is protected by Row Level Security. The service_role key must
 * never be used by this app.
 */
export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url.replace(/\/$/, '')) && !url.startsWith('http://localhost') && !url.startsWith('http://127.0.0.1')) return null;
  return { url: url.replace(/\/$/, ''), anonKey };
}

export const isSupabaseConfigured = (): boolean => getSupabaseConfig() !== null;
