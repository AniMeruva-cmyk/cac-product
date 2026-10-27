import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { sharedLimiterStatus } from '@/lib/rate-limit';
import { aiConfigured } from '@/lib/ai/claude';

export const dynamic = 'force-dynamic';

/**
 * Health check for uptime monitoring. Reports states, never values: no keys,
 * URLs, counts or error messages. The shared-limiter check is a real database
 * round trip, cached for 30 seconds per server instance.
 *
 * - rateLimit.configured   the environment has what the shared limiter needs
 * - rateLimit.reachable    the database answered
 * - rateLimit.functioning  a counted hit succeeded (secret accepted)
 * - rateLimit.mode         "shared", or "per-instance" (local fallback active)
 * - ai                     "not-configured" | "enabled" (paid calls possible,
 *                          budget enforced) | "parser-only" (key present but
 *                          the budget cannot be verified, so no paid calls)
 * - status                 "ok" | "degraded"; HTTP 200 either way so a
 *                          monitor can alert on the field rather than on a
 *                          flapping status code. "degraded" when a configured
 *                          shared limiter is not functioning.
 */
export async function GET() {
  const rl = await sharedLimiterStatus();
  const ai = !aiConfigured() ? 'not-configured' : rl.functioning ? 'enabled' : 'parser-only';
  const degraded = rl.configured && !rl.functioning;
  return NextResponse.json(
    {
      ok: true,
      status: degraded ? 'degraded' : 'ok',
      app: 'mobilityrelay',
      hostedWorkspaceConfigured: isSupabaseConfigured(),
      rateLimit: { configured: rl.configured, reachable: rl.reachable, functioning: rl.functioning, mode: rl.mode, checkedAt: rl.checkedAt },
      ai,
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
