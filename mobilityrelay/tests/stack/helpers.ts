/**
 * Helpers for tests that run against a real Supabase server stack over HTTP:
 * the local stack (scripts/local-stack/stack.sh) or a hosted STAGING project.
 *
 * Configuration comes from the environment (never from the repository):
 *   STACK_URL, STACK_ANON_KEY, STACK_SERVICE_KEY  required
 *   STACK_MAIL_URL   local mail catcher; when absent (hosted staging), email
 *                    links are produced with the Auth admin API instead and
 *                    no email is sent.
 *   STACK_DB_URL     optional direct SQL (local stack only) for setup steps
 *                    a project owner would do in the SQL editor.
 * Never point these at production.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createHmac, randomUUID } from 'node:crypto';

export const URL_ = process.env.STACK_URL ?? '';
export const ANON = process.env.STACK_ANON_KEY ?? '';
export const SERVICE = process.env.STACK_SERVICE_KEY ?? '';
export const MAIL = process.env.STACK_MAIL_URL ?? '';
export const configured = Boolean(URL_ && ANON && SERVICE);
if (configured && /mobilityrelay\.vercel\.app|prod/i.test(URL_)) throw new Error('Refusing to run stack tests against something that looks like production');

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
export const anon = () => createClient(URL_, ANON, opts);
export const service = () => createClient(URL_, SERVICE, opts);

export const runId = randomUUID().slice(0, 8);
export const email = (who: string) => `${who}-${runId}@mobilityrelay.test`;
export const PASSWORD = `Stack-test-${runId}-pw!`;

/** Latest Auth email to `to`, decoded (quoted-printable), or null. */
export async function lastMail(to: string, after = 0): Promise<string | null> {
  const r = await fetch(`${MAIL}/?to=${encodeURIComponent(to)}`);
  const all = ((await r.json()) as { raw: string; at: number }[]).filter((m) => m.at >= after);
  if (!all.length) return null;
  return all[all.length - 1]!.raw.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}
export async function waitMail(to: string, after = 0): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const m = await lastMail(to, after);
    if (m) return m;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`no email for ${to}`);
}
export function verifyLink(mail: string): string {
  const m = mail.match(/https?:\/\/[^\s"'<>]+\/verify\?[^\s"'<>]+/);
  if (!m) throw new Error('no verify link in email');
  return m[0].replace(/&amp;/g, '&');
}
/** Follows an Auth verify link like a browser and returns the tokens from the redirect. */
export async function followVerify(link: string): Promise<{ access_token?: string; refresh_token?: string; error?: string; location: string }> {
  const r = await fetch(link, { redirect: 'manual' });
  const location = r.headers.get('location') ?? '';
  const frag = new URLSearchParams(location.split('#')[1] ?? location.split('?')[1] ?? '');
  return { access_token: frag.get('access_token') ?? undefined, refresh_token: frag.get('refresh_token') ?? undefined, error: frag.get('error_description') ?? frag.get('error') ?? undefined, location };
}

/** A confirmed user signed in through the real Auth server. */
export async function user(who: string): Promise<{ id: string; email: string; sb: SupabaseClient; token: string }> {
  const e = email(who);
  const c = anon();
  const t0 = Date.now();
  const { data, error } = await c.auth.signUp({ email: e, password: PASSWORD });
  if (error) throw error;
  if (MAIL) await followVerify(verifyLink(await waitMail(e, t0)));
  else await service().auth.admin.updateUserById(data.user!.id, { email_confirm: true });
  const s = await c.auth.signInWithPassword({ email: e, password: PASSWORD });
  if (s.error) throw s.error;
  return { id: s.data.user!.id, email: e, sb: c, token: s.data.session!.access_token };
}

/** Client acting with a raw bearer token (to test expired or forged tokens). */
export const withToken = (token: string) => createClient(URL_, ANON, { ...opts, global: { headers: { Authorization: `Bearer ${token}` } } });

export const rpc = async <T = unknown>(sb: SupabaseClient, fn: string, args: Record<string, unknown> = {}) => {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
};

/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits), as authenticator apps compute it. */
export function totp(base32: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of base32.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const h = createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Enrol a TOTP factor and upgrade the session to aal2. Returns the factor id and secret. */
export async function enrollMfa(sb: SupabaseClient): Promise<{ factorId: string; secret: string }> {
  const e = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `stack-${runId}-${Math.random().toString(36).slice(2, 6)}` });
  if (e.error) throw e.error;
  const v = await sb.auth.mfa.challengeAndVerify({ factorId: e.data.id, code: totp(e.data.totp.secret) });
  if (v.error) throw v.error;
  return { factorId: e.data.id, secret: e.data.totp.secret };
}
