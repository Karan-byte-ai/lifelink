import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { computeSevenDayForecast, type StockInput, type StockLogInput } from '@/lib/prediction';

export async function GET(req: NextRequest) {
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Blood bank staff or admin login required.' }, { status: 403 });
  }

  await admin.rpc('release_expired_reservations');

  const requestedBankId = new URL(req.url).searchParams.get('bankId');
  let targetBankId = user.role === 'bank' ? user.bank_id : requestedBankId;

  let banksList: { id: string; name: string; type: string }[] = [];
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
    return NextResponse.json({ error: 'No blood bank assigned to this account.' }, { status: 404 });
  }

  const [{ data: bank }, { data: stock }, { data: reservations }, { data: logs }] =
    await Promise.all([
      admin.from('blood_banks').select('*').eq('id', targetBankId).single(),
      admin
        .from('stock')
        .select('id, bank_id, blood_group, units, updated_at')
        .eq('bank_id', targetBankId)
        .order('blood_group', { ascending: true }),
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

  const prediction = computeSevenDayForecast(
    (logs ?? []) as StockLogInput[],
    (stock ?? []) as StockInput[]
  );

  return NextResponse.json({
    bank,
    banksList,
    stock: stock ?? [],
    reservations: reservations ?? [],
    logs: logs ?? [],
    prediction,
  });
}
