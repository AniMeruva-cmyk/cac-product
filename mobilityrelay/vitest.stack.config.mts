import { defineConfig } from 'vitest/config';
import path from 'node:path';
/** Tests against a real Supabase server stack (local stack or hosted staging). See docs/STAGING.md. */
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: { include: ['tests/stack/**/*.test.ts'], environment: 'node', testTimeout: 60000, hookTimeout: 120000, fileParallelism: false },
});
