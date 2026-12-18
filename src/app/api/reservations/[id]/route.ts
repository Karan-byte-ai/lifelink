import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  // Auto-release expired holds first so status & stock are always accurate
  await admin.rpc('release_expired_reservations');

  const { data, error } = await admin
    .from('reservations')
    .select(
      'id, request_id, bank_id, blood_group, units, expires_at, status, qr_token, created_at, blood_banks(name, type, hospital, address, phone, lat, lng), requests(patient_name, for_whom, age, gender, purpose, address)'
    )
    .eq('id', id)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: 'Reservation not found' }, { status: 404 });
  }

  return NextResponse.json({ reservation: data });
}
