import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const ENV = { ...process.env };
async function load() {
  vi.resetModules();
  return import('@/lib/rate-limit');
}
function configureShared() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
  process.env.RATE_LIMIT_SECRET = 's'.repeat(32);
}
/** A fake shared database: one atomic counter per key and window, like mr_rate_hit. */
function fakeDb(opts: { down?: () => boolean; status?: number } = {}) {
  const hits = new Map<string, number>();
  const calls: Record<string, unknown>[] = [];
  const f = vi.fn(async (_url: string, init: RequestInit) => {
    if (opts.down?.()) throw new Error('ECONNREFUSED');
    if (opts.status) return new Response('{"message":"x"}', { status: opts.status });
    const b = JSON.parse(String(init.body)) as { p_key: string; p_limit: number; p_window_seconds: number };
    calls.push(b);
    // same parameter checks as mr_rate_hit (migration 0006)
    if (b.p_window_seconds < 1 || b.p_window_seconds > 86400 || b.p_limit < 1 || b.p_limit > 100000) return new Response('{"message":"Invalid rate limit parameters"}', { status: 400 });
    const n = (hits.get(b.p_key) ?? 0) + 1;
    hits.set(b.p_key, n);
    await new Promise((r) => setTimeout(r, Math.random() * 5)); // interleave concurrent requests
    return new Response(JSON.stringify(b.p_limit - n), { status: 200 });
  });
  vi.stubGlobal('fetch', f);
  return { f, hits, calls };
}

let warn: { mock: { calls: unknown[][] } };
beforeEach(() => {
  process.env = { ...ENV };
  delete process.env.RATE_LIMIT_SECRET;
  delete process.env.AI_DAILY_BUDGET;
  delete process.env.VERCEL;
  delete process.env.TRUST_PROXY_HEADERS;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.env = { ...ENV };
});
const events = () => warn.mock.calls.map((c: unknown[]) => JSON.parse(String(c[0])).event as string);

describe('ordinary rate limits', () => {
  it('use a per-instance window when the shared limiter is not configured (intentional, documented)', async () => {
    const m = await load();
    expect(m.sharedLimiterConfigured()).toBe(false);
    const r = [];
    for (let i = 0; i < 4; i++) r.push((await m.rateLimit('t:a', 3, 60)).ok);
    expect(r).toEqual([true, true, true, false]);
    expect((await m.rateLimit('t:b', 3, 60)).ok).toBe(true);
    expect(events()).toEqual([]); // not configured is a known state, not an incident
  });

  it('use the shared database counter when configured, sending the server secret', async () => {
    configureShared();
    const db = fakeDb();
    const m = await load();
    const r = [];
    for (let i = 0; i < 3; i++) r.push(await m.rateLimit('search:1.2.3.4', 2, 60));
    expect(r.map((x) => [x.ok, x.mode])).toEqual([[true, 'shared'], [true, 'shared'], [false, 'shared']]);
    expect(db.f.mock.calls[0]![0]).toBe('https://x.supabase.co/rest/v1/rpc/mr_rate_hit');
    expect(db.calls[0]).toEqual({ p_secret: 's'.repeat(32), p_key: 'search:1.2.3.4', p_window_seconds: 60, p_limit: 2 });
  });

  it('degrade to the local limiter (not open) during a database outage, and log it', async () => {
    configureShared();
    fakeDb({ down: () => true });
    const m = await load();
    const r = [];
    for (let i = 0; i < 3; i++) r.push(await m.rateLimit('k:x', 2, 60));
    expect(r.map((x) => [x.ok, x.mode])).toEqual([[true, 'per-instance'], [true, 'per-instance'], [false, 'per-instance']]);
    expect(events()).toContain('rate_limit.degraded');
    expect(warn.mock.calls.join(' ')).not.toContain('s'.repeat(32));
  });
});

describe('paid-AI budget', () => {
  it('stops paid calls after the daily allowance', async () => {
    configureShared();
    process.env.AI_DAILY_BUDGET = '2';
    fakeDb();
    const m = await load();
    const d = [await m.aiBudget(), await m.aiBudget(), await m.aiBudget(), await m.aiBudget()];
    expect(d.map((x) => x.allowed)).toEqual([true, true, false, false]);
    expect(d[2]).toEqual({ allowed: false, reason: 'exhausted' });
    expect(events().filter((e: string) => e === "ai.budget_exhausted")).toHaveLength(1); // logged once, not per request
  });

  it('makes NO paid call when the budget cannot be verified: not configured', async () => {
    process.env.AI_DAILY_BUDGET = '1000';
    const m = await load();
    expect(await m.aiBudget()).toEqual({ allowed: false, reason: 'unverifiable' });
  });

  it('makes NO paid call when the shared database is unreachable (no per-instance budget)', async () => {
    configureShared();
    fakeDb({ down: () => true });
    const m = await load();
    for (let i = 0; i < 5; i++) expect((await m.aiBudget()).allowed).toBe(false);
    expect(events()).toContain('ai.budget_unverifiable');
  });

  it('makes NO paid call when the database rejects the secret', async () => {
    configureShared();
    fakeDb({ status: 403 });
    const m = await load();
    expect(await m.aiBudget()).toEqual({ allowed: false, reason: 'unverifiable' });
  });

  it('recovers when the database comes back, and an outage in the middle never over-spends', async () => {
    configureShared();
    process.env.AI_DAILY_BUDGET = '3';
    let down = false;
    fakeDb({ down: () => down });
    const m = await load();
    const allowed: boolean[] = [];
    for (let i = 0; i < 2; i++) allowed.push((await m.aiBudget()).allowed);
    down = true;
    for (let i = 0; i < 5; i++) allowed.push((await m.aiBudget()).allowed);
    down = false;
    for (let i = 0; i < 5; i++) allowed.push((await m.aiBudget()).allowed);
    expect(allowed.filter(Boolean)).toHaveLength(3);
  });

  it('50 concurrent requests against a budget of 10 allow exactly 10', async () => {
    configureShared();
    process.env.AI_DAILY_BUDGET = '10';
    fakeDb();
    const m = await load();
    const d = await Promise.all(Array.from({ length: 50 }, () => m.aiBudget()));
    expect(d.filter((x) => x.allowed)).toHaveLength(10);
  });

  it('ignores invalid budget settings', async () => {
    process.env.AI_DAILY_BUDGET = '-5';
    expect((await load()).aiDailyBudget()).toBe(500);
    process.env.AI_DAILY_BUDGET = 'lots';
    expect((await load()).aiDailyBudget()).toBe(500);
  });
});

describe('health status', () => {
  it('distinguishes configured, reachable and functioning; caches for 30 s', async () => {
    let m = await load();
    expect(await m.sharedLimiterStatus()).toMatchObject({ configured: false, reachable: false, functioning: false, mode: 'per-instance' });
    configureShared();
    let down = true;
    const db = fakeDb({ down: () => down });
    m = await load();
    const t = Date.now();
    expect(await m.sharedLimiterStatus(t)).toMatchObject({ configured: true, reachable: false, functioning: false, mode: 'per-instance' });
    down = false;
    expect((await m.sharedLimiterStatus(t + 1000)).functioning).toBe(false); // cached
    expect(await m.sharedLimiterStatus(t + 31_000)).toMatchObject({ configured: true, reachable: true, functioning: true, mode: 'shared' });
    expect(db.calls.at(-1)).toMatchObject({ p_key: 'health:probe' });
  });

  it('reachable but not functioning when the secret is rejected', async () => {
    configureShared();
    fakeDb({ status: 401 });
    const m = await load();
    expect(await m.sharedLimiterStatus()).toMatchObject({ configured: true, reachable: true, functioning: false });
  });
});

describe('client identity', () => {
  const req = (h: Record<string, string>) => new Request('http://x', { headers: h });
  it('trusts forwarding headers only on Vercel or behind a declared trusted proxy', async () => {
    let m = await load();
    expect(m.clientKey(req({ 'x-real-ip': '9.9.9.9' }))).toBe('untrusted-proxy'); // spoofable elsewhere
    process.env.VERCEL = '1';
    m = await load();
    expect(m.clientKey(req({ 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))).toBe('9.9.9.9');
    expect(m.clientKey(req({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))).toBe('1.1.1.1');
    expect(m.clientKey(req({}))).toBe('unknown');
    expect(m.clientKey(req({ 'x-real-ip': 'a'.repeat(500) })).length).toBe(64);
  });
});
