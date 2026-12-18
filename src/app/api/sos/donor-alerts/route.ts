import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

const respondSchema = z.object({
  match_id: z.string().uuid(),
  decision: z.enum(['accepted', 'declined']),
  eta_minutes: z.coerce.number().int().min(5).max(120).optional(),
});

export async function GET() {
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();
  if (!admin || !user) {
    return NextResponse.json({ alerts: [] });
  }

  const { data: donor } = await admin
    .from('donors')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!donor) {
    return NextResponse.json({ alerts: [] });
  }

  const { data: matches } = await admin
    .from('sos_matches')
    .select(
      'id, request_id, radius_km, distance_km, status, eta_minutes, notified_at, requests(id, hospital_name, blood_group, units, urgency, priority_score, status)'
    )
    .eq('donor_id', donor.id)
    .order('notified_at', { ascending: false })
    .limit(10);

  return NextResponse.json({ alerts: matches ?? [] });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();
  if (!admin || !user) {
    return NextResponse.json({ error: 'Sign in as a donor to respond.' }, { status: 401 });
  }

  const parsed = respondSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid SOS response.' }, { status: 400 });
  }

  const { data: donor } = await admin
    .from('donors')
    .select('id, response_count, accepted_count')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!donor) {
    return NextResponse.json({ error: 'Donor profile not found.' }, { status: 404 });
  }

  const { data: match } = await admin
    .from('sos_matches')
    .select('id, request_id, donor_id, distance_km, status')
    .eq('id', parsed.data.match_id)
    .eq('donor_id', donor.id)
    .maybeSingle();

  if (!match) {
    return NextResponse.json({ error: 'SOS alert not found.' }, { status: 404 });
  }

  const eta =
    parsed.data.decision === 'accepted'
      ? parsed.data.eta_minutes ?? Math.max(10, Math.round(match.distance_km * 4 + 8))
      : null;

  await admin
    .from('sos_matches')
    .update({
      status: parsed.data.decision,
      eta_minutes: eta,
      responded_at: new Date().toISOString(),
    })
    .eq('id', match.id);

  await admin
    .from('donors')
    .update({
      response_count: (donor.response_count ?? 0) + 1,
      accepted_count:
        (donor.accepted_count ?? 0) + (parsed.data.decision === 'accepted' ? 1 : 0),
    })
    .eq('id', donor.id);

  if (parsed.data.decision === 'accepted') {
    await admin
      .from('requests')
      .update({ status: 'matched' })
      .eq('id', match.request_id)
      .eq('status', 'open');
  }

  logger.info('sos.donor.responded', {
    request_id: match.request_id,
    decision: parsed.data.decision,
    eta_minutes: eta,
  });

  return NextResponse.json({ ok: true, status: parsed.data.decision, eta_minutes: eta });
}
