import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { runSosEscalationForRequest } from '@/lib/sos';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  // Advance escalation ladder if timer elapsed
  await runSosEscalationForRequest(admin, id);

  const { data: reqRow } = await admin
    .from('requests')
    .select(
      'id, patient_name, hospital_name, address, lat, lng, blood_group, units, urgency, priority_score, escalation_stage, status, created_at'
    )
    .eq('id', id)
    .maybeSingle();

  if (!reqRow) {
    return NextResponse.json({ error: 'SOS request not found.' }, { status: 404 });
  }

  const [banksRes, matchesRes] = await Promise.all([
    admin.rpc('find_nearby_banks', {
      p_lat: reqRow.lat,
      p_lng: reqRow.lng,
      p_radius_km: 30,
    }),
    admin
      .from('sos_matches')
      .select(
        'id, radius_km, distance_km, compatibility_rank, status, eta_minutes, notified_at, responded_at, donors(blood_group, approx_area, users(name, phone))'
      )
      .eq('request_id', id)
      .order('compatibility_rank', { ascending: true })
      .order('distance_km', { ascending: true }),
  ]);

  const banksWithStock = (Array.isArray(banksRes.data) ? banksRes.data : [])
    .filter((b) => Number(b.stock_items?.[reqRow.blood_group]?.units ?? 0) > 0)
    .slice(0, 8)
    .map((b) => ({
      id: b.id,
      name: b.name,
      type: b.type,
      hospital: b.hospital,
      address: b.address,
      phone: b.phone,
      lat: b.lat,
      lng: b.lng,
      distance_km: b.distance_km,
      units_available: Number(b.stock_items?.[reqRow.blood_group]?.units ?? 0),
    }));

  // Privacy: reveal donor full name & phone ONLY after donor accepts
  const matches = (matchesRes.data ?? []).map((m) => {
    const donorObj = Array.isArray(m.donors) ? m.donors[0] : m.donors;
    const userObj = donorObj?.users
      ? Array.isArray(donorObj.users)
        ? donorObj.users[0]
        : donorObj.users
      : null;

    const accepted = m.status === 'accepted';
    const fullName = userObj?.name ?? 'Mumbai Donor';
    return {
      id: m.id,
      radius_km: m.radius_km,
      distance_km: m.distance_km,
      compatibility_rank: m.compatibility_rank,
      status: m.status,
      eta_minutes: m.eta_minutes,
      notified_at: m.notified_at,
      responded_at: m.responded_at,
      blood_group: donorObj?.blood_group ?? reqRow.blood_group,
      approx_area: donorObj?.approx_area ?? 'Mumbai',
      display_name: accepted ? fullName : fullName.split(' ')[0],
      phone: accepted ? userObj?.phone ?? null : null,
    };
  });

  return NextResponse.json({
    request: reqRow,
    banks: banksWithStock,
    matches,
    counts: {
      notified: matches.length,
      accepted: matches.filter((m) => m.status === 'accepted').length,
      declined: matches.filter((m) => m.status === 'declined').length,
    },
  });
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  const result = await runSosEscalationForRequest(admin, id, { forceNextStage: true });
  return NextResponse.json({ ok: true, ...result });
}
