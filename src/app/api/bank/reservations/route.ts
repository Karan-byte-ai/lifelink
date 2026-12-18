import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

const actionSchema = z.object({
  reservation_id: z.string().uuid(),
  status: z.enum(['collected', 'cancelled']),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Blood bank staff or admin login required.' }, { status: 403 });
  }

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid reservation update.' },
      { status: 400 }
    );
  }

  const { reservation_id, status } = parsed.data;

  const { data: resRow } = await admin
    .from('reservations')
    .select('id, bank_id')
    .eq('id', reservation_id)
    .maybeSingle();

  if (!resRow) {
    return NextResponse.json({ error: 'Reservation not found.' }, { status: 404 });
  }

  if (user.role === 'bank' && user.bank_id !== resRow.bank_id) {
    return NextResponse.json(
      { error: 'Bank staff can only manage reservations for their own bank.' },
      { status: 403 }
    );
  }

  const { data: updated, error } = await admin.rpc('update_reservation_status', {
    p_reservation_id: reservation_id,
    p_new_status: status,
    p_actor_id: user.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  logger.info('bank.reservation.updated', {
    reservation_id,
    status,
    bank_id: resRow.bank_id,
    actor_role: user.role,
  });

  return NextResponse.json({
    ok: true,
    reservation: Array.isArray(updated) ? updated[0] : updated,
  });
}
