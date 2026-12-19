import { Bike } from 'lucide-react';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { RiderDeliveryClient } from '@/components/RiderDeliveryClient';

export const dynamic = 'force-dynamic';

export default async function RiderDeliveryPage({
  params,
}: {
  params: Promise<{ deliveryId: string }>;
}) {
  const { deliveryId } = await params;
  const admin = createAdminSupabaseClient();

  const { data: delivery } = admin
    ? await admin
        .from('deliveries')
        .select(
          '*, blood_banks(name, address, phone, lat, lng), delivery_riders(*)'
        )
        .eq('id', deliveryId)
        .maybeSingle()
    : { data: null };

  if (!delivery) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-zinc-900">Rider Dispatch Not Found</h1>
      </div>
    );
  }

  const acceptedStatuses = [
    'rider_accepted',
    'training_completed',
    'picked_up',
    'in_transit',
    'delivered',
  ];
  const hasAccepted = acceptedStatuses.includes(delivery.status);

  const initialData = {
    id: delivery.id,
    package_label: 'Medical package',
    provider: delivery.provider,
    mode: delivery.mode,
    status: delivery.status,
    pickup_bank: Array.isArray(delivery.blood_banks)
      ? delivery.blood_banks[0]
      : delivery.blood_banks,
    drop_area: delivery.drop_area,
    drop_address: hasAccepted ? delivery.drop_address : null,
    drop_lat: hasAccepted ? delivery.drop_lat : null,
    drop_lng: hasAccepted ? delivery.drop_lng : null,
    base_fare: delivery.base_fare || delivery.fare,
    fare: delivery.fare,
    rider_bonus: delivery.rider_bonus,
    rider_payout: delivery.rider_payout || delivery.fare + delivery.rider_bonus,
    rider: Array.isArray(delivery.delivery_riders)
      ? delivery.delivery_riders[0]
      : delivery.delivery_riders,
    max_transit_minutes: delivery.max_transit_minutes,
    checklist_completed: delivery.checklist_completed,
    picked_up_at: delivery.picked_up_at,
    delivered_at: delivery.delivered_at,
    rider_name: delivery.rider_name ?? null,
    rider_phone: delivery.rider_phone ?? null,
    rider_vehicle_model: delivery.rider_vehicle_model ?? null,
    rider_vehicle_number: delivery.rider_vehicle_number ?? null,
    rider_lat: delivery.rider_lat ?? null,
    rider_lng: delivery.rider_lng ?? null,
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <Bike className="h-3.5 w-3.5" />
          Simulated Partner Rider Portal
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          Medical Cold-Chain Dispatch
        </h1>
      </div>

      <RiderDeliveryClient deliveryId={deliveryId} initialData={initialData} />
    </div>
  );
}
