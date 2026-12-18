import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

export async function POST(req: NextRequest) {
  const configuredSecret = process.env.CRON_SECRET;
  const providedSecret = req.headers.get('x-cron-secret');

  if (!configuredSecret || !providedSecret || providedSecret !== configuredSecret) {
    logger.warn('cron.release_expired_holds.unauthorized');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const { data, error } = await admin.rpc('release_expired_reservations');
  if (error) {
    logger.error('cron.release_expired_holds.failed', { message: error.message });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  logger.info('cron.release_expired_holds.completed', { releasedCount: data ?? 0 });
  return NextResponse.json({ ok: true, released: data ?? 0 });
}
