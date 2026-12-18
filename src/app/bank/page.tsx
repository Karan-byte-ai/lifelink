import Link from 'next/link';
import { Building2, LogIn } from 'lucide-react';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { computeSevenDayForecast, type StockInput, type StockLogInput } from '@/lib/prediction';
import { BankDashboardClient } from '@/components/BankDashboardClient';

export const dynamic = 'force-dynamic';

export default async function BankDashboardPage() {
  const user = await getCurrentUserProfile();

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <LogIn className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900">Blood Bank Staff Login Required</h1>
        <p className="text-sm text-zinc-600">
          Sign in with a Blood Bank Staff account (or Admin Demo) to manage stock, incoming
          reservations, and deliveries.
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
  if (!admin) {
    return (
      <div className="rounded-3xl border border-red-100 bg-white p-8 text-center text-sm text-zinc-600">
        Supabase is not configured.
      </div>
    );
  }

  await admin.rpc('release_expired_reservations');

  let banksList: { id: string; name: string; type: string }[] = [];
  let targetBankId = user.bank_id;

  if (user.role === 'admin') {
    const { data } = await admin
      .from('blood_banks')
      .select('id, name, type')
      .order('name', { ascending: true });
    banksList = data ?? [];
    if (!targetBankId && banksList.length > 0) {
      targetBankId = banksList[0].id;
    }
  }

  if (!targetBankId) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center text-sm text-zinc-600">
        No blood bank is assigned to your account.
      </div>
    );
  }

  const [{ data: bank }, { data: stock }, { data: reservations }, { data: logs }] =
    await Promise.all([
      admin.from('blood_banks').select('*').eq('id', targetBankId).single(),
      admin
        .from('stock')
        .select('id, bank_id, blood_group, units, updated_at')
        .eq('bank_id', targetBankId),
      admin
        .from('reservations')
        .select(
          'id, request_id, bank_id, blood_group, units, expires_at, status, qr_token, created_at, requests(patient_name, purpose, urgency)'
        )
        .eq('bank_id', targetBankId)
        .order('created_at', { ascending: false })
        .limit(40),
      admin
        .from('stock_log')
        .select('id, bank_id, blood_group, delta, reason, actor_id, created_at')
        .eq('bank_id', targetBankId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

  if (!bank) {
    return (
      <div className="rounded-3xl border border-red-100 bg-white p-8 text-center text-sm text-zinc-600">
        Assigned blood bank not found.
      </div>
    );
  }

  const initialPrediction = computeSevenDayForecast(
    (logs ?? []) as StockLogInput[],
    (stock ?? []) as StockInput[]
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <Building2 className="h-3.5 w-3.5" />
          Blood Bank Staff Dashboard
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          Manage Stock, Reservations &amp; Cold-Chain Deliveries
        </h1>
      </div>

      <BankDashboardClient
        role={user.role as 'bank' | 'admin'}
        initialBank={bank}
        banksList={banksList}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        initialStock={(stock ?? []) as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        initialReservations={(reservations ?? []) as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        initialLogs={(logs ?? []) as any}
        initialPrediction={initialPrediction}
      />
    </div>
  );
}
