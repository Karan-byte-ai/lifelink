import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getCurrentUserProfile } from '@/lib/auth';
import { haversineDistanceKm } from '@/lib/blood';

const reviewSchema = z.object({
  delivery_id: z.string().uuid(),
  decision: z.enum(['approved', 'rejected']),
  max_transit_minutes: z.coerce.number().int().min(10).max(120).default(30),
  bank_note: z.string().trim().max(240).optional(),
});

export async function GET() {
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Bank staff or admin login required.' }, { status: 403 });
  }

  let query = admin
    .from('deliveries')
    .select(
      'id, reservation_id, bank_id, provider, mode, status, drop_area, fare, rider_bonus, max_transit_minutes, bank_note, created_at, blood_banks(id, name, lat, lng), reservations(blood_group, units, requests(patient_name, purpose)), prescriptions(id, file_path, file_name, status, reviewed_at), delivery_riders(name, vehicle_type, provider)'
    )
    .order('created_at', { ascending: false });

  if (user.role === 'bank' && user.bank_id) {
    query = query.eq('bank_id', user.bank_id);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const sorted = [...(data ?? [])].sort((a, b) => {
    if (a.mode === 'emergency' && b.mode !== 'emergency') return -1;
    if (a.mode !== 'emergency' && b.mode === 'emergency') return 1;
    return 0;
  });

  // Generate short-lived signed URLs for private prescriptions
  const enriched = await Promise.all(
    sorted.map(async (item) => {
      const presc = Array.isArray(item.prescriptions)
        ? item.prescriptions[0]
        : item.prescriptions;

      let signedUrl: string | null = null;
      if (presc?.file_path) {
        const { data: signed } = await admin.storage
          .from('prescriptions')
          .createSignedUrl(presc.file_path, 300);
        signedUrl = signed?.signedUrl ?? null;
      }

      return {
        ...item,
        prescription_signed_url: signedUrl,
      };
    })
  );

  return NextResponse.json({ deliveries: enriched });
}

export async function PATCH(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  const user = await getCurrentUserProfile();

  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Bank staff or admin login required.' }, { status: 403 });
  }

  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid review payload.' },
      { status: 400 }
    );
  }

  const { delivery_id, decision, max_transit_minutes, bank_note } = parsed.data;

  const { data: delivery } = await admin
    .from('deliveries')
    .select('id, bank_id, provider, status, blood_banks(lat, lng)')
    .eq('id', delivery_id)
    .maybeSingle();

  if (!delivery) {
    return NextResponse.json({ error: 'Delivery not found.' }, { status: 404 });
  }

  if (user.role === 'bank' && user.bank_id && delivery.bank_id !== user.bank_id) {
    return NextResponse.json(
      { error: 'You can only review deliveries for your assigned blood bank.' },
      { status: 403 }
    );
  }

  const now = new Date().toISOString();

  await admin
    .from('prescriptions')
    .update({
      status: decision,
      reviewed_by: user.id,
      reviewed_at: now,
    })
    .eq('delivery_id', delivery_id);

  if (decision === 'rejected') {
    await admin
      .from('deliveries')
      .update({
        status: 'rejected',
        bank_note: bank_note ?? 'Prescription rejected by blood bank staff.',
      })
      .eq('id', delivery_id);

    await admin.from('delivery_events').insert({
      delivery_id,
      event: `Prescription rejected by bank staff${bank_note ? `: ${bank_note}` : ''}`,
      actor: 'bank_staff',
    });

    return NextResponse.json({ ok: true, status: 'rejected' });
  }

  // Approved: assign ONE nearest available rider of the chosen provider
  const bankCoords = Array.isArray(delivery.blood_banks)
    ? delivery.blood_banks[0]
    : delivery.blood_banks;

  const { data: riders } = await admin
    .from('delivery_riders')
    .select('id, name, lat, lng')
    .eq('provider', delivery.provider)
    .eq('available', true);

  let assignedRider: { id: string; name: string } | null = null;
  if (riders && riders.length > 0 && bankCoords) {
    const sorted = [...riders].sort(
      (a, b) =>
        haversineDistanceKm(bankCoords.lat, bankCoords.lng, a.lat, a.lng) -
        haversineDistanceKm(bankCoords.lat, bankCoords.lng, b.lat, b.lng)
    );
    assignedRider = { id: sorted[0].id, name: sorted[0].name };
    await admin.from('delivery_riders').update({ available: false }).eq('id', assignedRider.id);
  }

  const nextStatus = assignedRider ? 'rider_assigned' : 'approved';

  await admin
    .from('deliveries')
    .update({
      status: nextStatus,
      max_transit_minutes,
      assigned_rider_id: assignedRider?.id ?? null,
      bank_note: bank_note ?? null,
    })
    .eq('id', delivery_id);

  await admin.from('delivery_events').insert({
    delivery_id,
    event: assignedRider
      ? `Prescription approved (max ${max_transit_minutes} min transit) · Dispatched to single ${delivery.provider.toUpperCase()} rider (${assignedRider.name})`
      : `Prescription approved (max ${max_transit_minutes} min transit)`,
    actor: 'bank_staff',
  });

  return NextResponse.json({
    ok: true,
    status: nextStatus,
    assigned_rider: assignedRider,
  });
}
