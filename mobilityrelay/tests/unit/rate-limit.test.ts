import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const ENV = { ...process.env };
async function load() {
  vi.resetModules();
  return import('@/lib/rate-limit');
}

beforeEach(() => {
  process.env = { ...ENV };
  delete process.env.RATE_LIMIT_SECRET;
});
afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...ENV };
});

describe('rate limiter', () => {
  it('falls back to a per-instance window when the shared limiter is not configured', async () => {
    const m = await load();
    expect(m.rateLimitMode()).toBe('per-instance');
    const r = [];
    for (let i = 0; i < 4; i++) r.push((await m.rateLimit('t:a', 3, 60)).ok);
    expect(r).toEqual([true, true, true, false]);
    expect((await m.rateLimit('t:b', 3, 60)).ok).toBe(true);
  });

  it('uses the shared database counter when configured, sending the server secret', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    process.env.RATE_LIMIT_SECRET = 's'.repeat(32);
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    let remaining = 1;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(remaining--), { status: 200 });
    }));
    const m = await load();
    expect(m.rateLimitMode()).toBe('shared');
    expect(await m.rateLimit('search:1.2.3.4', 2, 60)).toMatchObject({ ok: true, mode: 'shared' });
    expect(await m.rateLimit('search:1.2.3.4', 2, 60)).toMatchObject({ ok: true, mode: 'shared' });
    expect(await m.rateLimit('search:1.2.3.4', 2, 60)).toMatchObject({ ok: false, mode: 'shared' });
    expect(calls[0]!.url).toBe('https://x.supabase.co/rest/v1/rpc/mr_rate_hit');
    expect(calls[0]!.body).toEqual({ p_secret: 's'.repeat(32), p_key: 'search:1.2.3.4', p_window_seconds: 60, p_limit: 2 });
  });

  it('degrades to the local limiter (not open) when the shared limiter is unreachable', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    process.env.RATE_LIMIT_SECRET = 's'.repeat(32);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const m = await load();
    const r = [];
    for (let i = 0; i < 3; i++) r.push(await m.rateLimit('k', 2, 60));
    expect(r.map((x) => [x.ok, x.mode])).toEqual([[true, 'per-instance'], [true, 'per-instance'], [false, 'per-instance']]);
  });

  it('AI budget stops paid calls after the daily allowance', async () => {
    process.env.AI_DAILY_BUDGET = '2';
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const m = await load();
    expect([await m.withinAiBudget(), await m.withinAiBudget(), await m.withinAiBudget()]).toEqual([true, true, false]);
  });

  it('identifies clients by the platform-set address', async () => {
    const m = await load();
    expect(m.clientKey(new Request('http://x', { headers: { 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '1.1.1.1, 2.2.2.2' } }))).toBe('9.9.9.9');
    expect(m.clientKey(new Request('http://x', { headers: { 'x-forwarded-for': '1.1.1.1, 2.2.2.2' } }))).toBe('1.1.1.1');
    expect(m.clientKey(new Request('http://x'))).toBe('unknown');
  });
});
