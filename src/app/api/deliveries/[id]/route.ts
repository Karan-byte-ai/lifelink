import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import {
  DELIVERY_OTP_TTL_MINUTES,
  generateNumericCode,
  hashDeliveryCode,
} from '@/lib/delivery/crypto';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const view = new URL(req.url).searchParams.get('view'); // 'rider' | 'patient'
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  const { data: delivery, error } = await admin
    .from('deliveries')
    .select(
      'id, reservation_id, bank_id, provider, mode, status, drop_address, drop_area, drop_lat, drop_lng, base_fare, fare, rider_bonus, rider_payout, assigned_rider_id, max_transit_minutes, checklist_completed, bank_note, picked_up_at, delivered_at, created_at, blood_banks(name, address, lat, lng, phone), delivery_riders(id, name, vehicle_type, provider, lat, lng), prescriptions(status, reviewed_at)'
    )
    .eq('id', id)
    .maybeSingle();

  if (error || !delivery) {
    return NextResponse.json({ error: 'Delivery not found.' }, { status: 404 });
  }

  const { data: events } = await admin
    .from('delivery_events')
    .select('id, event, actor, created_at')
    .eq('delivery_id', id)
    .order('created_at', { ascending: true });

  // Strict rider privacy: never expose blood group, units, or full drop address before acceptance
  if (view === 'rider') {
    const acceptedStatuses = [
      'rider_accepted',
      'training_completed',
      'picked_up',
      'in_transit',
      'delivered',
    ];
    const hasAccepted = acceptedStatuses.includes(delivery.status);

    return NextResponse.json({
      delivery: {
        id: delivery.id,
        package_label: 'Medical package',
        provider: delivery.provider,
        mode: delivery.mode,
        status: delivery.status,
        pickup_bank: delivery.blood_banks,
        drop_area: delivery.drop_area,
        drop_address: hasAccepted ? delivery.drop_address : null,
        drop_lat: hasAccepted ? delivery.drop_lat : null,
        drop_lng: hasAccepted ? delivery.drop_lng : null,
        base_fare: delivery.base_fare || delivery.fare,
        fare: delivery.fare,
        rider_bonus: delivery.rider_bonus,
        rider_payout: delivery.rider_payout || delivery.fare + delivery.rider_bonus,
        rider: delivery.delivery_riders,
        max_transit_minutes: delivery.max_transit_minutes,
        checklist_completed: delivery.checklist_completed,
        picked_up_at: delivery.picked_up_at,
        delivered_at: delivery.delivered_at,
      },
      events: events ?? [],
    });
  }

  return NextResponse.json({
    delivery,
    events: events ?? [],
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

  const otp = generateNumericCode(6);
  const hash = hashDeliveryCode(otp, id);
  const expiresAt = new Date(Date.now() + DELIVERY_OTP_TTL_MINUTES * 60 * 1000).toISOString();

  const { error } = await admin
    .from('deliveries')
    .update({
      delivery_otp_hash: hash,
      delivery_otp_expires_at: expiresAt,
      otp_attempts: 0,
    })
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await admin.from('delivery_events').insert({
    delivery_id: id,
    event: 'Patient generated a fresh Delivery OTP',
    actor: 'patient',
  });

  return NextResponse.json({ ok: true, delivery_otp: otp, expires_at: expiresAt });
}
