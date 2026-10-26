import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

/** Liveness check for deployment monitoring. Reveals no secrets. */
export function GET() {
  return NextResponse.json({ ok: true, app: 'mobilityrelay', hostedWorkspaceConfigured: isSupabaseConfigured() });
}
