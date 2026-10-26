import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { rateLimitMode } from '@/lib/rate-limit';
import { aiConfigured } from '@/lib/ai/claude';

export const dynamic = 'force-dynamic';

/** Liveness check for deployment monitoring. Reports configuration modes only; reveals no secrets. */
export function GET() {
  return NextResponse.json({
    ok: true,
    app: 'mobilityrelay',
    hostedWorkspaceConfigured: isSupabaseConfigured(),
    rateLimit: rateLimitMode(),
    ai: aiConfigured() ? 'configured' : 'not-configured',
  });
}
