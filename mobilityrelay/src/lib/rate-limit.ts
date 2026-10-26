import 'server-only';

/**
 * Rate limiting for API routes.
 *
 * Shared mode (production): counters live in PostgreSQL (migration 0006) so
 * every serverless instance enforces the same window. Used when the Supabase
 * URL/anon key and the server-only RATE_LIMIT_SECRET are configured.
 *
 * Fallback mode: an in-memory fixed window per server instance. It still stops
 * bursts from one client on a warm instance but is not a global quota. The
 * health endpoint reports which mode is active, so this is never silent.
 *
 * If the shared limiter is unreachable, requests fall back to the local
 * limiter (degraded, not open).
 */
const buckets = new Map<string, { count: number; reset: number }>();

export function localRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfter: number } {
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    return { ok: true, retryAfter: 0 };
  }
  b.count++;
  return b.count <= limit ? { ok: true, retryAfter: 0 } : { ok: false, retryAfter: Math.ceil((b.reset - now) / 1000) };
}

function sharedConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.RATE_LIMIT_SECRET;
  return url && anon && secret && secret.length >= 24 ? { url, anon, secret } : null;
}

export function rateLimitMode(): 'shared' | 'per-instance' {
  return sharedConfig() ? 'shared' : 'per-instance';
}

/** Returns ok=false when the caller is over `limit` hits in the current `windowSec` window. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number; mode: 'shared' | 'per-instance' }> {
  const cfg = sharedConfig();
  if (cfg) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2500);
      const r = await fetch(`${cfg.url}/rest/v1/rpc/mr_rate_hit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: cfg.anon, authorization: `Bearer ${cfg.anon}` },
        body: JSON.stringify({ p_secret: cfg.secret, p_key: key, p_window_seconds: windowSec, p_limit: limit }),
        signal: ctrl.signal,
        cache: 'no-store',
      }).finally(() => clearTimeout(timer));
      if (r.ok) {
        const remaining = Number(await r.json());
        const retryAfter = windowSec - (Math.floor(Date.now() / 1000) % windowSec);
        return { ok: remaining >= 0, retryAfter, mode: 'shared' };
      }
      console.warn(JSON.stringify({ event: 'rate_limit.shared_unavailable', status: r.status }));
    } catch {
      console.warn(JSON.stringify({ event: 'rate_limit.shared_unavailable', status: 'network' }));
    }
  }
  const l = localRateLimit(key, limit, windowSec * 1000);
  return { ...l, mode: 'per-instance' };
}

/**
 * Daily budget for paid AI calls across all visitors. When it runs out the
 * routes keep working with the local rule-based parser instead of calling the
 * model. Override with AI_DAILY_BUDGET (calls per UTC day).
 */
export async function withinAiBudget(): Promise<boolean> {
  const budget = Math.max(1, Number(process.env.AI_DAILY_BUDGET) || 500);
  const r = await rateLimit('ai-budget:day', budget, 86400);
  if (!r.ok) console.warn(JSON.stringify({ event: 'ai.budget_exhausted', budget, mode: r.mode }));
  return r.ok;
}

/**
 * Client identifier. On Vercel, x-real-ip and x-forwarded-for are set by the
 * platform edge (client-supplied values are overwritten), so they are trusted
 * there. Elsewhere, put the app behind a proxy that does the same.
 */
export function clientKey(req: Request): string {
  const real = req.headers.get('x-real-ip');
  if (real) return real.trim();
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0]!.trim() : '') || 'unknown';
}
