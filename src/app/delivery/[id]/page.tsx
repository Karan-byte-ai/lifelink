import Link from 'next/link';
import { Truck } from 'lucide-react';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { DeliveryTrackerClient } from '@/components/DeliveryTrackerClient';

export const dynamic = 'force-dynamic';

export default async function DeliveryTrackerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const admin = createAdminSupabaseClient();

  const { data: delivery } = admin
    ? await admin
        .from('deliveries')
        .select(
          'id, provider, mode, status, drop_address, drop_area, drop_lat, drop_lng, base_fare, fare, rider_bonus, rider_payout, max_transit_minutes, bank_note, picked_up_at, delivered_at, blood_banks(name, address, phone, lat, lng), delivery_riders(name, vehicle_type, provider, lat, lng), prescriptions(status)'
        )
        .eq('id', id)
        .maybeSingle()
    : { data: null };

  if (!delivery) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center space-y-3">
        <h1 className="text-xl font-bold text-zinc-900">Delivery Not Found</h1>
        <Link href="/reservations" className="text-xs font-bold text-red-700 hover:underline">
          ← Back to My Reservations
        </Link>
      </div>
    );
  }

  const { data: events } = admin
    ? await admin
        .from('delivery_events')
        .select('id, event, actor, created_at')
        .eq('delivery_id', id)
        .order('created_at', { ascending: true })
    : { data: [] };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <Truck className="h-3.5 w-3.5" />
          Live Blood Delivery Tracker
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          Delivery #{id.slice(0, 8).toUpperCase()}
        </h1>
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <DeliveryTrackerClient deliveryId={id} initialDelivery={delivery as any} initialEvents={events ?? []} />
    </div>
  );
}
