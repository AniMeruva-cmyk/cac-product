/** The shared limiter's database function under real concurrency (PostgREST + PostgreSQL). */
import { beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { anon, configured, runId, service } from './helpers';

const SECRET = randomBytes(24).toString('hex');

describe.skipIf(!configured)('shared rate limiter (real database)', () => {
  beforeAll(async () => {
    // Owner step: store the server secret (hosted: SQL editor; never in the repo).
    const r = await service().from('rate_limit_config').upsert({ id: 1, secret: SECRET });
    if (r.error) throw new Error(r.error.message);
  });
  const hit = (key: string, limit: number, secret = SECRET) =>
    anon().rpc('mr_rate_hit', { p_secret: secret, p_key: key, p_window_seconds: 3600, p_limit: limit });

  it('100 concurrent hits against a limit of 30 allow exactly 30 (atomic counting)', async () => {
    const key = `ai-budget:stack-${runId}`;
    const res = await Promise.all(Array.from({ length: 100 }, () => hit(key, 30)));
    expect(res.every((r) => !r.error)).toBe(true);
    const remaining = res.map((r) => r.data as number);
    expect(remaining.filter((n) => n >= 0)).toHaveLength(30);
    expect(new Set(remaining).size).toBe(100); // every hit got a distinct count
  });

  it('a wrong or missing secret is refused and counts nothing', async () => {
    const key = `search:stack-${runId}`;
    for (const s of ['wrong-secret-wrong-secret-wrong', '', SECRET.slice(0, -1)]) expect((await hit(key, 5, s)).error?.message).toMatch(/not authorized/);
    expect((await hit(key, 5)).data).toBe(4); // first counted hit
  });

  it('one client cannot use up another client’s allowance (keys are server-chosen and separate)', async () => {
    for (let i = 0; i < 5; i++) await hit(`search:1.1.1.1-${runId}`, 3);
    expect((await hit(`search:2.2.2.2-${runId}`, 3)).data).toBe(2);
  });

  it('rejects out-of-range parameters', async () => {
    expect((await anon().rpc('mr_rate_hit', { p_secret: SECRET, p_key: 'x', p_window_seconds: 0, p_limit: 5 })).error).not.toBeNull();
    expect((await anon().rpc('mr_rate_hit', { p_secret: SECRET, p_key: 'x', p_window_seconds: 60, p_limit: 0 })).error).not.toBeNull();
  });

  it('counters and the secret are not readable or writable by clients', async () => {
    expect((await anon().from('rate_limit_hits').select('*')).error).not.toBeNull();
    expect((await anon().from('rate_limit_hits').insert({ key: 'x', window_start: new Date().toISOString(), hits: -1000 })).error).not.toBeNull();
    expect((await anon().from('rate_limit_config').select('secret')).error).not.toBeNull();
  });
});
