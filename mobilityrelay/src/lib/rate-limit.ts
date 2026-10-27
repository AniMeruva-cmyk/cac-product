import 'server-only';
import { log } from '@/lib/log';

/**
 * Rate limiting and the paid-AI budget for API routes.
 *
 * Shared mode: counters live in PostgreSQL (migration 0006, `mr_rate_hit`), so
 * every serverless instance enforces the same window. It needs the Supabase
 * URL and anon key plus the server-only RATE_LIMIT_SECRET (24+ characters).
 *
 * Two deliberately different degraded-mode policies:
 *
 * 1. Ordinary request limits (`rateLimit`). If the shared limiter is not
 *    configured or cannot be reached, requests are limited per server instance
 *    instead. This keeps free features (the keyword parser) available during a
 *    database outage while still stopping bursts from one client on a warm
 *    instance. It is degraded, not open, and is logged.
 *
 * 2. The paid-AI budget (`aiBudget`). Spending must never depend on
 *    per-instance memory, because each new instance would start a fresh
 *    budget. If the global budget cannot be VERIFIED in the shared database,
 *    no paid model call is made: callers fall back to the free parser.
 */

export type LimitMode = 'shared' | 'per-instance';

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

/** Configuration only. Whether the limiter actually works is `sharedLimiterStatus()`. */
export function sharedLimiterConfigured(): boolean {
  return sharedConfig() !== null;
}

type HitResult = { ok: true; remaining: number } | { ok: false; reason: 'not-configured' | 'unreachable' | 'rejected' | 'bad-response'; status?: number };

/** One counted hit in the shared database window. Never throws. */
async function sharedHit(key: string, limit: number, windowSec: number, timeoutMs = 2500): Promise<HitResult> {
  const cfg = sharedConfig();
  if (!cfg) return { ok: false, reason: 'not-configured' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${cfg.url}/rest/v1/rpc/mr_rate_hit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: cfg.anon, authorization: `Bearer ${cfg.anon}` },
      body: JSON.stringify({ p_secret: cfg.secret, p_key: key.slice(0, 200), p_window_seconds: windowSec, p_limit: limit }),
      signal: ctrl.signal,
      cache: 'no-store',
    });
    if (!r.ok) {
      // 401/403: secret or key refused. 5xx: database or gateway down. Other 4xx: answered but refused the call.
      const reason = r.status === 401 || r.status === 403 ? 'rejected' : r.status >= 500 ? 'unreachable' : 'bad-response';
      return { ok: false, reason, status: r.status };
    }
    const remaining = Number(await r.json());
    return Number.isFinite(remaining) ? { ok: true, remaining } : { ok: false, reason: 'bad-response' };
  } catch (e) {
    return { ok: false, reason: 'unreachable', status: e instanceof Error && e.name === 'AbortError' ? -1 : 0 };
  } finally {
    clearTimeout(timer);
  }
}

/** Returns ok=false when the caller is over `limit` hits in the current `windowSec` window. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number; mode: LimitMode }> {
  const h = await sharedHit(key, limit, windowSec);
  if (h.ok) {
    const retryAfter = windowSec - (Math.floor(Date.now() / 1000) % windowSec);
    return { ok: h.remaining >= 0, retryAfter, mode: 'shared' };
  }
  if (h.reason !== 'not-configured') log.warn('rate_limit.degraded', { reason: h.reason, status: h.status, scope: key.split(':')[0] });
  const l = localRateLimit(key, limit, windowSec * 1000);
  return { ...l, mode: 'per-instance' };
}

export function aiDailyBudget(): number {
  const n = Math.floor(Number(process.env.AI_DAILY_BUDGET));
  return Number.isFinite(n) && n >= 1 && n <= 100000 ? n : 500;
}

export type AiBudgetDecision =
  | { allowed: true; remaining: number }
  | { allowed: false; reason: 'exhausted' | 'unverifiable' };

/**
 * Reserve one paid AI call from the global daily budget (UTC day). The
 * reservation is atomic in the database (INSERT … ON CONFLICT DO UPDATE), so
 * concurrent requests on any number of instances cannot overspend. A call is
 * counted when it is reserved, even if the model call later fails: the budget
 * errs towards spending less.
 */
export async function aiBudget(): Promise<AiBudgetDecision> {
  const budget = aiDailyBudget();
  const h = await sharedHit('ai-budget:day', budget, 86400);
  if (!h.ok) {
    log.warn('ai.budget_unverifiable', { reason: h.reason, status: h.ok ? undefined : h.status });
    return { allowed: false, reason: 'unverifiable' };
  }
  if (h.remaining < 0) {
    // Logged once per instance per day, not per request.
    const day = new Date().toISOString().slice(0, 10);
    if (exhaustedLogged !== day) {
      exhaustedLogged = day;
      log.warn('ai.budget_exhausted', { budget });
    }
    return { allowed: false, reason: 'exhausted' };
  }
  return { allowed: true, remaining: h.remaining };
}
let exhaustedLogged = '';

/** @deprecated use aiBudget(); kept for callers that only need a yes/no. */
export async function withinAiBudget(): Promise<boolean> {
  return (await aiBudget()).allowed;
}

export interface LimiterStatus {
  configured: boolean;
  reachable: boolean;
  functioning: boolean;
  mode: LimitMode;
  checkedAt: string;
}
let statusCache: { at: number; value: LimiterStatus } | null = null;

/**
 * Live check of the shared limiter for the health endpoint: a real counted hit
 * on a dedicated key with a high limit. Cached for 30 seconds per instance so
 * the public health endpoint cannot be used to load the database.
 */
export async function sharedLimiterStatus(now = Date.now()): Promise<LimiterStatus> {
  if (statusCache && now - statusCache.at < 30_000) return statusCache.value;
  const configured = sharedLimiterConfigured();
  let reachable = false;
  let functioning = false;
  if (configured) {
    // mr_rate_hit accepts limits up to 100000 (migration 0006)
    const h = await sharedHit('health:probe', 100_000, 60, 2000);
    reachable = h.ok || h.reason === 'rejected' || h.reason === 'bad-response';
    functioning = h.ok;
    if (!h.ok) log.warn('rate_limit.health_failed', { reason: h.reason, status: h.status });
  }
  const value: LimiterStatus = { configured, reachable, functioning, mode: functioning ? 'shared' : 'per-instance', checkedAt: new Date(now).toISOString() };
  statusCache = { at: now, value };
  return value;
}

/**
 * Client identifier for rate limiting.
 *
 * x-real-ip / x-forwarded-for are only trustworthy when a proxy you control
 * overwrites them. Vercel does (it sets VERCEL=1 at runtime and replaces any
 * client-supplied value). Anywhere else, set TRUST_PROXY_HEADERS=1 only when
 * the app sits behind such a proxy; otherwise these headers are ignored and
 * all clients share one conservative bucket rather than letting a caller pick
 * a fresh identity per request.
 */
export function clientKey(req: Request): string {
  const trusted = process.env.VERCEL === '1' || process.env.TRUST_PROXY_HEADERS === '1';
  if (!trusted) return 'untrusted-proxy';
  const real = req.headers.get('x-real-ip');
  if (real) return real.trim().slice(0, 64);
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0]!.trim().slice(0, 64) : '') || 'unknown';
}

/** Test hook. */
export function _resetForTests() {
  buckets.clear();
  statusCache = null;
  exhaustedLogged = '';
}
