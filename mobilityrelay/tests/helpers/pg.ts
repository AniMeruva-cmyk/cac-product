/** Embedded PostgreSQL (PGlite) with a minimal stand-in for Supabase's auth schema and roles. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

export async function createDb(migrations = ['0001_schema.sql', '0002_functions.sql', '0003_platform.sql', '0004_safety.sql', '0005_private_photos.sql', '0006_rate_limits.sql', '0007_safety_hardening.sql', '0008_pilot_metrics.sql', '0009_org_accepted_equipment.sql', '0010_admin_security.sql']) {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  for (const f of migrations) await db.exec(readFileSync(path.join(__dirname, '../../supabase/migrations', f), 'utf8'));
  /** Act as a user. `aal` is the session's assurance level from the access token (aal2 = signed in with two-step verification). */
  const as = async <T>(uid: string | null, fn: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2'): Promise<T> => {
    await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`);
    await db.exec(`select set_config('request.jwt.claims', '${uid ? JSON.stringify({ sub: uid, role: 'authenticated', aal }) : ''}', false)`);
    await db.exec(uid ? 'set role authenticated' : 'set role anon');
    try {
      return await fn();
    } finally {
      await db.exec('reset role');
    }
  };
  const rpc = async (fn: string, args: unknown[]) => {
    const ph = args.map((_, i) => `$${i + 1}`).join(', ');
    const r = await db.query<Record<string, unknown>>(`select public.${fn}(${ph}) as v`, args);
    return r.rows[0]!.v;
  };
  const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
  const addUser = async (id: string, email: string) => db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, email]);
  return { db, as, rpc, rows, addUser };
}
export const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
