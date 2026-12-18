import Link from 'next/link';
import { TicketCheck, LogIn } from 'lucide-react';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { MyReservationsClient } from '@/components/MyReservationsClient';

export const dynamic = 'force-dynamic';

export default async function ReservationsPage() {
  const user = await getCurrentUserProfile();

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <LogIn className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900">Sign in to view your holds</h1>
        <p className="text-sm text-zinc-600">
          Sign in (or use Demo Patient) before reserving so your 30-minute QR passes are saved to
          your account.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/login"
            className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
          >
            Sign In / Demo Mode
          </Link>
          <Link
            href="/find-blood"
            className="rounded-xl border border-zinc-200 px-5 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
          >
            Find Blood
          </Link>
        </div>
      </div>
    );
  }

  const admin = createAdminSupabaseClient();
  let reservations: unknown[] = [];

  if (admin) {
    await admin.rpc('release_expired_reservations');
    const { data: reqs } = await admin.from('requests').select('id').eq('requester_id', user.id);
    const reqIds = (reqs ?? []).map((r) => r.id);
    if (reqIds.length > 0) {
      const { data } = await admin
        .from('reservations')
        .select(
          'id, request_id, bank_id, blood_group, units, expires_at, status, qr_token, created_at, blood_banks(name, type, hospital, address, phone, lat, lng), requests(patient_name, for_whom, purpose)'
        )
        .in('request_id', reqIds)
        .order('created_at', { ascending: false });
      reservations = data ?? [];
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <TicketCheck className="h-3.5 w-3.5" />
          30-Minute Hold Passes
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          My Blood Reservations
        </h1>
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <MyReservationsClient initialList={reservations as any} />
    </div>
  );
}
