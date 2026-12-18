import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getCurrentUserProfile } from '@/lib/auth';
import { MAX_CODE_ATTEMPTS, verifyDeliveryCodeHash } from '@/lib/delivery/crypto';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';

const verifySchema = z.object({
  delivery_id: z.string().uuid('Enter a valid delivery ID or scan the rider QR code'),
  pickup_code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit pickup code'),
  action: z.enum(['lookup', 'handover']).default('lookup'),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(`verify-pickup:${getClientIp(req.headers)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many verification attempts. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Bank staff or admin login required.' }, { status: 403 });
  }

  const parsed = verifySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid verification input.' },
      { status: 400 }
    );
  }

  const { delivery_id, pickup_code, action } = parsed.data;

  const { data: delivery } = await admin
    .from('deliveries')
    .select(
      'id, reservation_id, bank_id, provider, mode, status, pickup_code_hash, pickup_code_expires_at, pickup_attempts, max_transit_minutes, reservations(id, blood_group, units, requests(patient_name, purpose)), delivery_riders(name, vehicle_type)'
    )
    .eq('id', delivery_id)
    .maybeSingle();

  if (!delivery) {
    return NextResponse.json({ error: 'Delivery record not found.' }, { status: 404 });
  }

  if (user.role === 'bank' && user.bank_id && delivery.bank_id !== user.bank_id) {
    return NextResponse.json(
      { error: 'This delivery belongs to a different blood bank.' },
      { status: 403 }
    );
  }

  if (delivery.pickup_attempts >= MAX_CODE_ATTEMPTS) {
    return NextResponse.json(
      { error: 'Pickup code locked due to too many wrong attempts. Rider must regenerate.' },
      { status: 429 }
    );
  }

  if (
    delivery.pickup_code_expires_at &&
    new Date(delivery.pickup_code_expires_at).getTime() < Date.now()
  ) {
    return NextResponse.json(
      { error: 'Pickup code has expired. Rider must regenerate a fresh code.' },
      { status: 400 }
    );
  }

  const isValid = verifyDeliveryCodeHash(pickup_code, delivery.id, delivery.pickup_code_hash);
  if (!isValid) {
    const nextAttempts = delivery.pickup_attempts + 1;
    await admin
      .from('deliveries')
      .update({ pickup_attempts: nextAttempts })
      .eq('id', delivery.id);

    return NextResponse.json(
      {
        error: `Wrong pickup code (${MAX_CODE_ATTEMPTS - nextAttempts} attempts remaining).`,
      },
      { status: 400 }
    );
  }

  const reservation = Array.isArray(delivery.reservations)
    ? delivery.reservations[0]
    : delivery.reservations;

  if (action === 'handover') {
    if (!['training_completed', 'picked_up'].includes(delivery.status)) {
      return NextResponse.json(
        { error: `Cannot hand over while delivery status is ${delivery.status}.` },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    await admin
      .from('deliveries')
      .update({
        status: 'in_transit',
        picked_up_at: now,
      })
      .eq('id', delivery.id);

    if (reservation?.id) {
      await admin.rpc('update_reservation_status', {
        p_reservation_id: reservation.id,
        p_new_status: 'collected',
        p_actor_id: user.id,
      });
    }

    await admin.from('delivery_events').insert({
      delivery_id: delivery.id,
      event: `Blood bank verified pickup code & handed over cold box (max ${delivery.max_transit_minutes} min transit)`,
      actor: 'bank_staff',
    });

    return NextResponse.json({
      ok: true,
      status: 'in_transit',
      reservation,
      rider: delivery.delivery_riders,
      max_transit_minutes: delivery.max_transit_minutes,
    });
  }

  return NextResponse.json({
    ok: true,
    status: delivery.status,
    delivery_id: delivery.id,
    provider: delivery.provider,
    mode: delivery.mode,
    max_transit_minutes: delivery.max_transit_minutes,
    reservation,
    rider: delivery.delivery_riders,
  });
}
