import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getProviderQuotes, type RawRiderRow } from '@/lib/delivery/providers';
import {
  DELIVERY_OTP_TTL_MINUTES,
  generateNumericCode,
  hashDeliveryCode,
} from '@/lib/delivery/crypto';

const createDeliverySchema = z.object({
  reservation_id: z.string().uuid(),
  provider: z.enum(['uber', 'ola', 'rapido']),
  mode: z.enum(['standard', 'emergency']).default('standard'),
  drop_address: z.string().trim().min(3, 'Drop address is required').max(250),
  drop_area: z.string().trim().min(2).max(120),
  drop_lat: z.coerce.number().min(18.85).max(19.35),
  drop_lng: z.coerce.number().min(72.72).max(73.05),
});

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: 'Invalid form submission.' }, { status: 400 });
  }

  const file = formData.get('prescription');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { error: 'Doctor prescription / hospital requisition upload is required.' },
      { status: 400 }
    );
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json(
      { error: 'Prescription file must be 5 MB or smaller.' },
      { status: 400 }
    );
  }

  const parsed = createDeliverySchema.safeParse({
    reservation_id: formData.get('reservation_id'),
    provider: formData.get('provider'),
    mode: formData.get('mode') || 'standard',
    drop_address: formData.get('drop_address'),
    drop_area: formData.get('drop_area'),
    drop_lat: formData.get('drop_lat'),
    drop_lng: formData.get('drop_lng'),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid delivery request fields.' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: reservation } = await admin
    .from('reservations')
    .select('id, bank_id, status, blood_banks(id, name, address, lat, lng)')
    .eq('id', data.reservation_id)
    .maybeSingle();

  if (!reservation) {
    return NextResponse.json({ error: 'Reservation not found.' }, { status: 404 });
  }

  if (reservation.status !== 'active') {
    return NextResponse.json(
      { error: `Reservation is ${reservation.status}; only active holds can be delivered.` },
      { status: 400 }
    );
  }

  const bank = Array.isArray(reservation.blood_banks)
    ? reservation.blood_banks[0]
    : reservation.blood_banks;

  if (!bank) {
    return NextResponse.json({ error: 'Pickup blood bank not found.' }, { status: 404 });
  }

  const { data: riderRows } = await admin
    .from('delivery_riders')
    .select('id, provider, name, vehicle_type, lat, lng, available')
    .eq('available', true);

  const quotes = getProviderQuotes({
    pickup: { lat: bank.lat, lng: bank.lng, label: bank.name, address: bank.address },
    drop: { lat: data.drop_lat, lng: data.drop_lng, label: data.drop_area, address: data.drop_address },
    mode: data.mode,
    riders: (riderRows ?? []) as RawRiderRow[],
  });

  const chosenQuote = quotes.find((q) => q.provider === data.provider);
  if (!chosenQuote) {
    return NextResponse.json({ error: 'Selected delivery provider unavailable.' }, { status: 400 });
  }

  const { data: deliveryRow, error: delErr } = await admin
    .from('deliveries')
    .insert({
      reservation_id: reservation.id,
      requester_id: user?.id ?? null,
      bank_id: bank.id,
      provider: data.provider,
      mode: data.mode,
      status: 'pending_bank_approval',
      drop_address: data.drop_address,
      drop_area: data.drop_area,
      drop_lat: data.drop_lat,
      drop_lng: data.drop_lng,
      base_fare: chosenQuote.baseFareInr,
      fare: chosenQuote.totalFareInr,
      rider_bonus: chosenQuote.medicalBonusInr,
      rider_payout: chosenQuote.totalFareInr,
      max_transit_minutes: data.mode === 'emergency' ? 20 : 40,
    })
    .select('id')
    .single();

  if (delErr || !deliveryRow) {
    return NextResponse.json(
      { error: delErr?.message ?? 'Failed to create delivery request.' },
      { status: 500 }
    );
  }

  // Generate 4-digit Handover Delivery OTP (returned once to patient; only hash stored in DB)
  const deliveryOtp = generateNumericCode(4);
  const otpHash = hashDeliveryCode(deliveryOtp, deliveryRow.id);
  const otpExpiresAt = new Date(Date.now() + DELIVERY_OTP_TTL_MINUTES * 60 * 1000).toISOString();

  await admin
    .from('deliveries')
    .update({
      delivery_otp_hash: otpHash,
      delivery_otp_expires_at: otpExpiresAt,
    })
    .eq('id', deliveryRow.id);

  // Upload prescription into private Storage bucket
  const safeExt = (file.name.split('.').pop() || 'pdf').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  const filePath = `${deliveryRow.id}/${Date.now()}.${safeExt || 'pdf'}`;
  const fileBuffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await admin.storage
    .from('prescriptions')
    .upload(filePath, fileBuffer, {
      contentType: file.type || 'application/octet-stream',
      upsert: true,
    });

  if (uploadErr) {
    await admin.from('deliveries').delete().eq('id', deliveryRow.id);
    return NextResponse.json(
      { error: `Prescription upload failed: ${uploadErr.message}` },
      { status: 500 }
    );
  }

  await admin.from('prescriptions').insert({
    delivery_id: deliveryRow.id,
    file_path: filePath,
    file_name: file.name,
    status: 'pending',
  });

  await admin.from('delivery_events').insert({
    delivery_id: deliveryRow.id,
    event: `Delivery requested (${data.mode}, ${data.provider.toUpperCase()}) · pending bank prescription approval`,
    actor: 'patient',
  });

  return NextResponse.json({
    ok: true,
    delivery_id: deliveryRow.id,
    delivery_otp: deliveryOtp,
    notice: 'Delivery is arranged by the bank; transport conditions are set by the bank.',
  });
}
