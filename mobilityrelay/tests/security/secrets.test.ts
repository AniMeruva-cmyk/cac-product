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
  it('application source reads only the public Supabase variables from the environment', () => {
    const files = walk(path.join(root, 'src')).filter((f) => /\.(ts|tsx)$/.test(f));
    const used = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/process\.env\.([A-Z0-9_]+)/g)) used.add(m[1]!);
    expect([...used].sort()).toEqual(['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_URL']);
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

  it.skipIf(!existsSync(path.join(root, '.next/static')))('client bundle contains no service-role key or private keys', () => {
    const files = walk(path.join(root, '.next/static')).filter((f) => f.endsWith('.js'));
    expect(files.length).toBeGreaterThan(0);
    const hits: string[] = [];
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      for (const re of SECRET_PATTERNS) if (re.test(t)) hits.push(`${path.relative(root, f)} ~ ${re}`);
    }
    expect(hits).toEqual([]);
  });
});
