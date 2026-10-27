/**
 * Static security checks: no secrets in source or in the client bundle, and
 * only the two public Supabase variables are read by application code.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const SECRET_PATTERNS = [
  /service_role/i,
  /SUPABASE_SERVICE/i,
  /eyJhbGciOiJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, // JWT (Supabase keys are JWTs)
  /sk_(live|test)_[A-Za-z0-9]{10,}/,
  /-----BEGIN (RSA )?PRIVATE KEY-----/,
  /ghp_[A-Za-z0-9]{20,}/,
];

describe('secrets', () => {
  it('application source reads only public variables, and server secrets only in server-only modules', () => {
    const files = walk(path.join(root, 'src')).filter((f) => /\.(ts|tsx)$/.test(f));
    const used = new Set<string>();
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
        used.add(m[1]!);
        if (!m[1]!.startsWith('NEXT_PUBLIC_')) {
          // A non-public variable may only be read in a module that cannot be bundled for the browser.
          expect(src, `${f} reads ${m[1]} without importing 'server-only'`).toMatch(/import 'server-only'/);
        }
      }
    }
    expect([...used].sort()).toEqual(['AI_DAILY_BUDGET', 'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'NEXT_PUBLIC_ROUTING_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_URL', 'RATE_LIMIT_SECRET', 'TRUST_PROXY_HEADERS', 'VERCEL']);
  });

  it('no secret-looking strings in source, migrations or docs', () => {
    const files = [...walk(path.join(root, 'src')), ...walk(path.join(root, 'supabase')), ...walk(path.join(root, 'docs')), path.join(root, '.env.example')].filter((f) => existsSync(f));
    const hits: string[] = [];
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      for (const re of SECRET_PATTERNS.slice(2)) if (re.test(t)) hits.push(`${path.relative(root, f)} ~ ${re}`);
    }
    expect(hits).toEqual([]);
  });

  it('no real .env files are present in the repository tree', () => {
    const envs = readdirSync(root).filter((f) => f.startsWith('.env') && f !== '.env.example');
    const ignored = readFileSync(path.join(root, '.gitignore'), 'utf8');
    if (envs.length) expect(ignored).toMatch(/\.env/);
    expect(ignored).toMatch(/^\.env\.local$/m);
  });

  it.skipIf(!existsSync(path.join(root, '.next/static')))('client bundle contains no service-role key or private keys (only the public anon key)', () => {
    const files = walk(path.join(root, '.next/static')).filter((f) => f.endsWith('.js'));
    expect(files.length).toBeGreaterThan(0);
    const hits: string[] = [];
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      for (const re of SECRET_PATTERNS) {
        if (re.source.startsWith('eyJ')) continue; // JWTs are checked by role below
        if (re.test(t)) hits.push(`${path.relative(root, f)} ~ ${re}`);
      }
      // The public anon key is a JWT and belongs in the bundle of a configured build.
      // Any other JWT role (service_role, authenticated, ...) must never ship.
      for (const m of t.matchAll(/eyJhbGciOiJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
        let role = 'unreadable';
        try {
          role = JSON.parse(Buffer.from(m[1]!, 'base64url').toString()).role ?? 'none';
        } catch {
          /* keep 'unreadable' */
        }
        if (role !== 'anon') hits.push(`${path.relative(root, f)} ~ JWT with role ${role}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
