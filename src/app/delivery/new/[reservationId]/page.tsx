import Link from 'next/link';
import { Truck } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { DeliveryRequestClient } from '@/components/DeliveryRequestClient';

export const dynamic = 'force-dynamic';

export default async function NewDeliveryPage({
  params,
  searchParams,
}: {
  params: Promise<{ reservationId: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { reservationId } = await params;
  const sp = await searchParams;
  const initialMode = sp.mode === 'emergency' ? 'emergency' : 'standard';

  const admin = createAdminSupabaseClient();
  const { data: reservation } = admin
    ? await admin
        .from('reservations')
        .select(
          'id, bank_id, blood_group, units, status, blood_banks(name, address, lat, lng), requests(patient_name, address)'
        )
        .eq('id', reservationId)
        .maybeSingle()
    : { data: null };

  if (!reservation) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center space-y-3">
        <h1 className="text-xl font-bold text-zinc-900">Reservation Not Found</h1>
        <p className="text-sm text-zinc-600">
          Please place a 30-minute hold on Find Blood before requesting delivery.
        </p>
        <Link
          href="/find-blood"
          className="inline-block rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white"
        >
          Go to Find Blood →
        </Link>
      </div>
    );
  }

  const bank = Array.isArray(reservation.blood_banks)
    ? reservation.blood_banks[0]
    : reservation.blood_banks;
  const reqInfo = Array.isArray(reservation.requests)
    ? reservation.requests[0]
    : reservation.requests;

  const t = await getTranslations('delivery');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <Truck className="h-3.5 w-3.5" />
          {t('badge')}
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          {t('title')} {bank?.name ?? 'Mumbai Blood Bank'}
        </h1>
      </div>

      <DeliveryRequestClient
        initialMode={initialMode}
        reservation={{
          id: reservation.id,
          blood_group: reservation.blood_group,
          units: reservation.units,
          bank_id: reservation.bank_id,
          bank_name: bank?.name ?? 'Mumbai Blood Bank',
          bank_address: bank?.address ?? 'Mumbai',
          bank_lat: bank?.lat ?? 19.076,
          bank_lng: bank?.lng ?? 72.8777,
          patient_name: reqInfo?.patient_name ?? 'Patient',
          default_address: reqInfo?.address ?? 'Mumbai',
        }}
      />
    </div>
  );
}
