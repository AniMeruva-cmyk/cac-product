import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests against a deployment wired to a real Supabase stack: the local
 * stack (scripts/local-stack) or a hosted STAGING preview. Requires
 * HOSTED_BASE_URL plus the STACK_* variables used by tests/stack. Never run
 * against production.
 */
const base = process.env.HOSTED_BASE_URL ?? '';
if (/mobilityrelay\.vercel\.app/.test(base)) throw new Error('Refusing to run hosted tests against production');
export default defineConfig({
  testDir: 'tests/hosted',
  timeout: 90_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: base, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ },
  ],
});
