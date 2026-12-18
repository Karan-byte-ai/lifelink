import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getUrgencyPriorityScore } from '@/lib/blood';
import { runSosEscalationForRequest } from '@/lib/sos';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';
import type { BloodGroup } from '@/types/database';

const sosSchema = z.object({
  blood_group: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  units: z.coerce.number().int().min(1).max(10),
  hospital_name: z.string().trim().min(2, 'Hospital or area is required').max(150),
  lat: z.coerce.number().min(18.85).max(19.35),
  lng: z.coerce.number().min(72.72).max(73.05),
  phone: z
    .string()
    .trim()
    .regex(/^(\+91[-\s]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit phone OTP'),
  urgency: z.enum(['critical', 'urgent', 'planned']).default('critical'),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(`sos-create:${getClientIp(req.headers)}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many SOS requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  const parsed = sosSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid SOS request.' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
  if (!isDemo || data.otp !== '123456') {
    return NextResponse.json(
      { error: 'Invalid OTP. In Demo Mode, use 123456 to verify your mobile number.' },
      { status: 400 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const priorityScore = getUrgencyPriorityScore(
    data.urgency,
    data.blood_group as BloodGroup
  );

  const { data: reqRow, error: insErr } = await admin
    .from('requests')
    .insert({
      requester_id: user?.id ?? null,
      patient_name: user?.user_metadata?.name || 'Emergency SOS Patient',
      for_whom: 'self',
      purpose: 'Emergency SOS',
      address: data.hospital_name,
      hospital_name: data.hospital_name,
      lat: data.lat,
      lng: data.lng,
      blood_group: data.blood_group,
      units: data.units,
      urgency: data.urgency,
      priority_score: priorityScore,
      is_sos: true,
      phone: data.phone,
      phone_verified: true,
      escalation_stage: '3km',
      status: 'open',
    })
    .select('id')
    .single();

  if (insErr || !reqRow) {
    return NextResponse.json(
      { error: insErr?.message ?? 'Failed to create SOS request.' },
      { status: 500 }
    );
  }

  // Parallel search: (a) nearby banks with stock + (b) initial 3km eligible compatible donors
  const [nearbyBanksRes, escalationRes] = await Promise.all([
    admin.rpc('find_nearby_banks', {
      p_lat: data.lat,
      p_lng: data.lng,
      p_radius_km: 30,
    }),
    runSosEscalationForRequest(admin, reqRow.id),
  ]);

  const banksWithStock = (Array.isArray(nearbyBanksRes.data) ? nearbyBanksRes.data : []).filter(
    (b) => {
      const units = Number(b.stock_items?.[data.blood_group]?.units ?? 0);
      return units > 0;
    }
  );

  logger.info('sos.created', {
    request_id: reqRow.id,
    blood_group: data.blood_group,
    urgency: data.urgency,
    priority_score: priorityScore,
    banks_with_stock: banksWithStock.length,
    donors_notified: escalationRes.newlyNotified,
  });

  return NextResponse.json({
    ok: true,
    request_id: reqRow.id,
    priority_score: priorityScore,
    banks_with_stock_count: banksWithStock.length,
    donors_notified: escalationRes.newlyNotified,
  });
}
