import Link from 'next/link';
import { ClipboardCheck, LogIn } from 'lucide-react';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { BankDeliveriesClient, type BankDeliveryItem } from '@/components/BankDeliveriesClient';

export const dynamic = 'force-dynamic';

export default async function BankDeliveriesPage() {
  const user = await getCurrentUserProfile();

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <LogIn className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900">Blood Bank Staff Login Required</h1>
        <p className="text-sm text-zinc-600">
          Sign in as Blood Bank Staff (or Admin) to review private prescriptions and set cold-chain
          transit times.
        </p>
        <Link
          href="/login"
          className="inline-block rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
        >
          Sign In / Demo Bank Staff →
        </Link>
      </div>
    );
  }

  const admin = createAdminSupabaseClient();
  let enriched: BankDeliveryItem[] = [];

  if (admin) {
    let query = admin
      .from('deliveries')
      .select(
        'id, provider, mode, status, drop_area, max_transit_minutes, created_at, blood_banks(name), reservations(blood_group, units, requests(patient_name, purpose)), prescriptions(file_path, file_name, status), delivery_riders(name, vehicle_type, provider)'
      )
      .order('created_at', { ascending: false });

    if (user.role === 'bank' && user.bank_id) {
      query = query.eq('bank_id', user.bank_id);
    }

    const { data } = await query;
    const sorted = [...(data ?? [])].sort((a, b) => {
      if (a.mode === 'emergency' && b.mode !== 'emergency') return -1;
      if (a.mode !== 'emergency' && b.mode === 'emergency') return 1;
      return 0;
    });
    enriched = await Promise.all(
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

        const resObj = Array.isArray(item.reservations)
          ? item.reservations[0]
          : item.reservations;

        return {
          id: item.id,
          provider: item.provider,
          mode: item.mode,
          status: item.status,
          drop_area: item.drop_area,
          max_transit_minutes: item.max_transit_minutes,
          created_at: item.created_at,
          prescription_signed_url: signedUrl,
          blood_banks: Array.isArray(item.blood_banks)
            ? item.blood_banks[0]
            : item.blood_banks,
          reservations: resObj
            ? {
                blood_group: resObj.blood_group,
                units: resObj.units,
                requests: Array.isArray(resObj.requests)
                  ? resObj.requests[0]
                  : resObj.requests,
              }
            : null,
          prescriptions: presc ? { file_name: presc.file_name, status: presc.status } : null,
          delivery_riders: Array.isArray(item.delivery_riders)
            ? item.delivery_riders[0]
            : item.delivery_riders,
        };
      })
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
            <ClipboardCheck className="h-3.5 w-3.5" />
            Blood Bank Staff · Prescription Approval
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
            Pending Blood Deliveries
          </h1>
        </div>
        <Link
          href="/bank/verify"
          className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800"
        >
          Go to Pickup Code Verification →
        </Link>
      </div>

      <BankDeliveriesClient initialDeliveries={enriched} />
    </div>
  );
}
