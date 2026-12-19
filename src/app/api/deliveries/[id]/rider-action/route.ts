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

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('accept'),
    rider_name: z.string().trim().min(2).max(80).optional(),
    rider_phone: z.string().trim().min(6).max(20).optional(),
    rider_vehicle_model: z.string().trim().min(2).max(60).optional(),
    rider_vehicle_number: z.string().trim().min(4).max(30).optional(),
  }),
  z.object({ action: z.literal('confirm_pickup') }),
  z.object({ action: z.literal('start_transit') }),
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
    otp: z
      .string()
      .trim()
      .regex(/^\d{4,6}$/, 'Enter the 4-digit patient handover OTP'),
  }),
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = checkRateLimit(`rider-action:${getClientIp(req.headers)}`, 40, 60_000);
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

  // 1. Accept Job (works from reserved / pending_bank_approval / approved / rider_assigned for instant demo flow)
  if (body.action === 'accept') {
    if (
      !['reserved', 'pending_bank_approval', 'approved', 'rider_assigned'].includes(
        delivery.status
      )
    ) {
      return NextResponse.json(
        { error: `Cannot accept delivery while status is ${delivery.status}.` },
        { status: 400 }
      );
    }

    // Update rider profile in delivery_riders if assigned
    if (delivery.assigned_rider_id && (body.rider_name || body.rider_phone || body.rider_vehicle_model || body.rider_vehicle_number)) {
      const { error: rErr } = await admin
        .from('delivery_riders')
        .update({
          ...(body.rider_name ? { name: body.rider_name } : {}),
          ...(body.rider_phone ? { phone: body.rider_phone } : {}),
          ...(body.rider_vehicle_model ? { vehicle_model: body.rider_vehicle_model } : {}),
          ...(body.rider_vehicle_number ? { vehicle_number: body.rider_vehicle_number } : {}),
        })
        .eq('id', delivery.assigned_rider_id);

      if (rErr && body.rider_name) {
        // Fallback if migration 007 columns are not yet applied
        await admin
          .from('delivery_riders')
          .update({
            name: body.rider_name,
            ...(body.rider_vehicle_model ? { vehicle_type: body.rider_vehicle_model } : {}),
          })
          .eq('id', delivery.assigned_rider_id);
      }
    }

    const { error: dErr } = await admin
      .from('deliveries')
      .update({
        status: 'rider_accepted',
        ...(body.rider_name ? { rider_name: body.rider_name } : {}),
        ...(body.rider_phone ? { rider_phone: body.rider_phone } : {}),
        ...(body.rider_vehicle_model ? { rider_vehicle_model: body.rider_vehicle_model } : {}),
        ...(body.rider_vehicle_number ? { rider_vehicle_number: body.rider_vehicle_number } : {}),
      })
      .eq('id', id);

    if (dErr) {
      await admin
        .from('deliveries')
        .update({ status: 'rider_accepted' })
        .eq('id', id);
    }

    await admin.from('delivery_events').insert({
      delivery_id: id,
      event: `Assigned rider${body.rider_name ? ` (${body.rider_name})` : ''} accepted the job`,
      actor: 'rider',
    });

    return NextResponse.json({ ok: true, status: 'rider_accepted' });
  }

  // 2. Confirm Pickup -> status: picked_up
  if (body.action === 'confirm_pickup') {
    if (
      !['rider_accepted', 'training_completed', 'rider_assigned', 'approved'].includes(
        delivery.status
      )
    ) {
      return NextResponse.json(
        { error: `Cannot confirm pickup while status is ${delivery.status}.` },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    await admin
      .from('deliveries')
      .update({
        status: 'picked_up',
        picked_up_at: delivery.picked_up_at ?? now,
      })
      .eq('id', id);

    await admin.from('delivery_events').insert({
      delivery_id: id,
      event: 'Rider confirmed pickup of sealed cold box from blood bank',
      actor: 'rider',
    });

    return NextResponse.json({ ok: true, status: 'picked_up', picked_up_at: now });
  }

  // 3. Start Transit -> status: in_transit
  if (body.action === 'start_transit') {
    if (!['picked_up', 'rider_accepted', 'training_completed'].includes(delivery.status)) {
      return NextResponse.json(
        { error: `Cannot start transit while status is ${delivery.status}.` },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    await admin
      .from('deliveries')
      .update({
        status: 'in_transit',
        picked_up_at: delivery.picked_up_at ?? now,
      })
      .eq('id', id);

    await admin.from('delivery_events').insert({
      delivery_id: id,
      event: 'Rider started transit · Live GPS tracking active',
      actor: 'rider',
    });

    return NextResponse.json({ ok: true, status: 'in_transit', picked_up_at: now });
  }

  // 4. Safe-handling training & 6-digit pickup code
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

  // 5. Complete Drop-Off with 4-digit Handover OTP -> status: delivered
  if (body.action === 'complete_dropoff') {
    if (!['picked_up', 'in_transit'].includes(delivery.status)) {
      return NextResponse.json(
        { error: 'Confirm pickup and start transit before completing drop-off.' },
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
        { error: 'Handover OTP has expired. Ask patient to generate a new OTP.' },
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
          error: `Incorrect Handover OTP (${MAX_CODE_ATTEMPTS - nextAttempts} attempts remaining).`,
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
      event: 'Handover OTP verified · Medical package delivered to patient/hospital',
      actor: 'rider',
    });

    return NextResponse.json({ ok: true, status: 'delivered', delivered_at: now });
  }

  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
}
