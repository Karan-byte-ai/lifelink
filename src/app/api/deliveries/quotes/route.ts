import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getProviderQuotes, type RawRiderRow } from '@/lib/delivery/providers';

const FALLBACK_RIDERS: RawRiderRow[] = [
  { id: 'sim-u1', provider: 'uber', name: 'Sameer K.', vehicle_type: 'Medical Bike', lat: 19.0065, lng: 72.8428, available: true },
  { id: 'sim-u2', provider: 'uber', name: 'Rajesh M.', vehicle_type: 'Cab Mini', lat: 19.0442, lng: 72.8331, available: true },
  { id: 'sim-o1', provider: 'ola', name: 'Mahesh T.', vehicle_type: 'Cab Mini', lat: 19.0155, lng: 72.8462, available: true },
  { id: 'sim-o2', provider: 'ola', name: 'Deepak R.', vehicle_type: 'Medical Bike', lat: 19.0598, lng: 72.8295, available: true },
  { id: 'sim-r1', provider: 'rapido', name: 'Karan G.', vehicle_type: 'Medical Bike', lat: 19.0038, lng: 72.8401, available: true },
  { id: 'sim-r2', provider: 'rapido', name: 'Tushar N.', vehicle_type: 'Medical Bike', lat: 19.0745, lng: 72.8780, available: true },
];

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const bankId = searchParams.get('bank_id');
  const dropLat = Number(searchParams.get('drop_lat') ?? 19.076);
  const dropLng = Number(searchParams.get('drop_lng') ?? 72.8777);
  const dropArea = searchParams.get('drop_area') ?? 'Mumbai';
  const dropAddress = searchParams.get('drop_address') ?? '';
  const mode = searchParams.get('mode') === 'emergency' ? 'emergency' : 'standard';

  if (!bankId) {
    return NextResponse.json({ error: 'bank_id is required' }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const { data: bank } = await admin
    .from('blood_banks')
    .select('id, name, address, lat, lng')
    .eq('id', bankId)
    .maybeSingle();

  if (!bank) {
    return NextResponse.json({ error: 'Blood bank not found' }, { status: 404 });
  }

  const { data: riderRows } = await admin
    .from('delivery_riders')
    .select('id, provider, name, vehicle_type, lat, lng, available')
    .eq('available', true);

  const riders: RawRiderRow[] =
    riderRows && riderRows.length > 0 ? (riderRows as RawRiderRow[]) : FALLBACK_RIDERS;

  const quotes = getProviderQuotes({
    pickup: {
      lat: bank.lat,
      lng: bank.lng,
      label: bank.name,
      address: bank.address,
    },
    drop: {
      lat: Number.isNaN(dropLat) ? 19.076 : dropLat,
      lng: Number.isNaN(dropLng) ? 72.8777 : dropLng,
      label: dropArea,
      address: dropAddress || undefined,
    },
    mode,
    riders,
  });

  return NextResponse.json({
    pickup: {
      bank_id: bank.id,
      name: bank.name,
      address: bank.address,
      lat: bank.lat,
      lng: bank.lng,
    },
    quotes,
  });
}
