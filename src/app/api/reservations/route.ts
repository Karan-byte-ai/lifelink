import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getUrgencyPriorityScore } from '@/lib/blood';
import type { BloodGroup } from '@/types/database';

const reserveSchema = z.object({
  bank_id: z.string().uuid('Invalid blood bank ID'),
  reserve_blood_group: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  units: z.coerce.number().int().min(1).max(10),
  patient_name: z.string().trim().min(2, 'Patient name is required').max(120),
  for_whom: z.enum(['self', 'other']).default('self'),
  age: z.coerce.number().int().min(0).max(120),
  gender: z.enum(['male', 'female', 'other']),
  purpose: z.string().trim().min(2, 'Medical purpose is required').max(200),
  address: z.string().trim().min(2, 'Address/area is required').max(250),
  lat: z.coerce.number().min(18.85).max(19.35),
  lng: z.coerce.number().min(72.72).max(73.05),
  urgency: z.enum(['critical', 'urgent', 'planned']).default('urgent'),
});

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  await admin.rpc('release_expired_reservations');

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ reservations: [] });
  }

  const { data: requests } = await admin
    .from('requests')
    .select('id')
    .eq('requester_id', user.id);

  const reqIds = (requests ?? []).map((r) => r.id);
  if (reqIds.length === 0) {
    return NextResponse.json({ reservations: [] });
  }

  const { data: reservations, error } = await admin
    .from('reservations')
    .select(
      'id, request_id, bank_id, blood_group, units, expires_at, status, qr_token, created_at, blood_banks(name, type, hospital, address, phone, lat, lng), requests(patient_name, for_whom, purpose)'
    )
    .in('request_id', reqIds)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ reservations: reservations ?? [] });
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

  const parsed = reserveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid reservation payload' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 1. Insert blood request record
  const priorityScore = getUrgencyPriorityScore(
    data.urgency,
    data.reserve_blood_group as BloodGroup
  );

  const { data: reqRow, error: reqErr } = await admin
    .from('requests')
    .insert({
      requester_id: user?.id ?? null,
      patient_name: data.patient_name,
      for_whom: data.for_whom,
      age: data.age,
      gender: data.gender,
      purpose: data.purpose,
      address: data.address,
      lat: data.lat,
      lng: data.lng,
      blood_group: data.reserve_blood_group,
      units: data.units,
      urgency: data.urgency,
      priority_score: priorityScore,
      is_sos: false,
      status: 'open',
    })
    .select('id')
    .single();

  if (reqErr || !reqRow) {
    return NextResponse.json(
      { error: reqErr?.message ?? 'Failed to create blood request.' },
      { status: 500 }
    );
  }

  // 2. Call atomic Postgres RPC with row-level lock (SELECT ... FOR UPDATE)
  const { data: reservation, error: resErr } = await admin.rpc('reserve_blood_units', {
    p_request_id: reqRow.id,
    p_bank_id: data.bank_id,
    p_blood_group: data.reserve_blood_group,
    p_units: data.units,
  });

  if (resErr || !reservation) {
    await admin.from('requests').update({ status: 'cancelled' }).eq('id', reqRow.id);
    const msg = resErr?.message ?? 'Reservation failed';
    const status = msg.toLowerCase().includes('insufficient') ? 409 : 400;
    return NextResponse.json({ error: msg }, { status });
  }

  const { data: bank } = await admin
    .from('blood_banks')
    .select('id, name, type, hospital, address, phone, lat, lng')
    .eq('id', data.bank_id)
    .single();

  const resRecord = Array.isArray(reservation) ? reservation[0] : reservation;

  return NextResponse.json({
    ok: true,
    reservation: resRecord,
    bank,
    patient_name: data.patient_name,
    purpose: data.purpose,
    notice: 'Blood is not sold in India. Only standard blood bank processing fees apply.',
  });
}
