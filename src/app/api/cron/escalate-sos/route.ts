import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { runSosEscalationForRequest } from '@/lib/sos';
import { logger } from '@/lib/logger';

export async function POST(req: NextRequest) {
  const configuredSecret = process.env.CRON_SECRET;
  const providedSecret = req.headers.get('x-cron-secret');

  if (!configuredSecret || !providedSecret || providedSecret !== configuredSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  const { data: openSos } = await admin
    .from('requests')
    .select('id')
    .eq('is_sos', true)
    .in('status', ['open', 'matched'])
    .neq('escalation_stage', '10km');

  let processed = 0;
  let totalNotified = 0;

  for (const row of openSos ?? []) {
    const res = await runSosEscalationForRequest(admin, row.id);
    processed += 1;
    totalNotified += res.newlyNotified;
  }

  logger.info('cron.escalate_sos.completed', { processed, totalNotified });
  return NextResponse.json({ ok: true, processed, totalNotified });
}
