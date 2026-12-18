import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import {
  MAX_CODE_ATTEMPTS,
  PICKUP_CODE_TTL_MINUTES,
  generateNumericCode,
  hashDeliveryCode,
  verifyDeliveryCodeHash,
} from '@/lib/delivery/crypto';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accept') }),
  z.object({
    action: z.literal('complete_training'),
    checklist: z.object({
      coldBoxSealed: z.literal(true),
      noShaking: z.literal(true),
      directRoute: z.literal(true),
      noStops: z.literal(true),
      doNotOpenBox: z.literal(true),
    }),
  }),
  z.object({ action: z.literal('regenerate_pickup_code') }),
  z.object({
    action: z.literal('complete_dropoff'),
    otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit patient delivery OTP'),
  }),
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = checkRateLimit(`rider-action:${getClientIp(req.headers)}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const { id } = await context.params;
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid rider action.' },
      { status: 400 }
    );
  }

  const { data: delivery } = await admin
    .from('deliveries')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!delivery) {
    return NextResponse.json({ error: 'Delivery not found.' }, { status: 404 });
  }

  const body = parsed.data;

  if (body.action === 'accept') {
    if (!['approved', 'rider_assigned'].includes(delivery.status)) {
      return NextResponse.json(
        { error: `Cannot accept delivery while status is ${delivery.status}.` },
        { status: 400 }
      );
    }

    await admin
      .from('deliveries')
      .update({ status: 'rider_accepted' })
      .eq('id', id);

    await admin.from('delivery_events').insert({
      delivery_id: id,
      event: 'Assigned rider accepted the special medical delivery',
      actor: 'rider',
    });

    return NextResponse.json({ ok: true, status: 'rider_accepted' });
  }

  if (body.action === 'complete_training' || body.action === 'regenerate_pickup_code') {
    if (
      body.action === 'complete_training' &&
      !['rider_accepted', 'training_completed'].includes(delivery.status)
    ) {
      return NextResponse.json(
        { error: 'Accept the delivery before completing safe-handling training.' },
        { status: 400 }
      );
    }

    const pickupCode = generateNumericCode(6);
    const pickupHash = hashDeliveryCode(pickupCode, id);
    const expiresAt = new Date(Date.now() + PICKUP_CODE_TTL_MINUTES * 60 * 1000).toISOString();

    await admin
      .from('deliveries')
      .update({
        status: delivery.status === 'rider_accepted' ? 'training_completed' : delivery.status,
        checklist_completed: true,
        pickup_code_hash: pickupHash,
        pickup_code_expires_at: expiresAt,
        pickup_attempts: 0,
      })
      .eq('id', id);

    await admin.from('delivery_events').insert({
      delivery_id: id,
      event:
        body.action === 'complete_training'
          ? 'Rider completed mandatory safe-handling training & 5-point checklist; pickup code issued'
          : 'Rider regenerated 6-digit pickup code',
      actor: 'rider',
    });

    return NextResponse.json({
      ok: true,
      status: 'training_completed',
      pickup_code: pickupCode,
      pickup_code_expires_at: expiresAt,
      qr_payload: `LIFELINK_PICKUP|DEL:${id}|CODE:${pickupCode}`,
    });
  }

  if (body.action === 'complete_dropoff') {
    if (!['picked_up', 'in_transit'].includes(delivery.status)) {
      return NextResponse.json(
        { error: 'Blood bank must verify pickup and hand over the cold box first.' },
        { status: 400 }
      );
    }

    if (delivery.otp_attempts >= MAX_CODE_ATTEMPTS) {
      return NextResponse.json(
        { error: 'Maximum wrong OTP attempts reached. Ask patient to regenerate OTP.' },
        { status: 429 }
      );
    }

    if (
      delivery.delivery_otp_expires_at &&
      new Date(delivery.delivery_otp_expires_at).getTime() < Date.now()
    ) {
      return NextResponse.json(
        { error: 'Delivery OTP has expired. Ask patient to generate a new OTP.' },
        { status: 400 }
      );
    }

    const valid = verifyDeliveryCodeHash(body.otp, id, delivery.delivery_otp_hash);
    if (!valid) {
      const nextAttempts = delivery.otp_attempts + 1;
      await admin
        .from('deliveries')
        .update({ otp_attempts: nextAttempts })
        .eq('id', id);

      return NextResponse.json(
        {
          error: `Incorrect Delivery OTP (${MAX_CODE_ATTEMPTS - nextAttempts} attempts remaining).`,
        },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    await admin
      .from('deliveries')
      .update({
        status: 'delivered',
        delivered_at: now,
      })
      .eq('id', id);

    if (delivery.assigned_rider_id) {
      await admin
        .from('delivery_riders')
        .update({ available: true })
        .eq('id', delivery.assigned_rider_id);
    }

    await admin.from('delivery_events').insert({
      delivery_id: id,
      event: 'Delivery OTP verified · Medical package delivered to patient/family',
      actor: 'rider',
    });

    return NextResponse.json({ ok: true, status: 'delivered' });
  }

  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
}
