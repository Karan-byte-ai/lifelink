import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { haversineDistanceKm } from '@/lib/blood';

const locationSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  const parsed = locationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid GPS coordinates.' }, { status: 400 });
  }

  const { lat, lng } = parsed.data;
  const { data: delivery } = await admin
    .from('deliveries')
    .select('id, assigned_rider_id, drop_lat, drop_lng')
    .eq('id', id)
    .maybeSingle();

  if (!delivery) {
    return NextResponse.json({ error: 'Delivery not found.' }, { status: 404 });
  }

  const now = new Date().toISOString();

  // Update assigned rider coordinates (works even before migration 006)
  if (delivery.assigned_rider_id) {
    await admin
      .from('delivery_riders')
      .update({ lat, lng })
      .eq('id', delivery.assigned_rider_id);
  }

  // Update deliveries.rider_lat/lng if migration 006 columns are present
  await admin
    .from('deliveries')
    .update({
      rider_lat: lat,
      rider_lng: lng,
      rider_updated_at: now,
    })
    .eq('id', id);

  const remainingKm = haversineDistanceKm(lat, lng, delivery.drop_lat, delivery.drop_lng);
  const etaMinutes = Math.max(1, Math.round(remainingKm * 3.2));

  return NextResponse.json({
    ok: true,
    rider_lat: lat,
    rider_lng: lng,
    remaining_km: remainingKm,
    eta_minutes: etaMinutes,
    updated_at: now,
  });
}
