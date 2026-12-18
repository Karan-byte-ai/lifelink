import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

const adjustSchema = z.object({
  bank_id: z.string().uuid(),
  blood_group: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  delta: z.coerce.number().int().min(-100).max(100).refine((v) => v !== 0, {
    message: 'Delta must be non-zero',
  }),
  reason: z.enum(['donation', 'issued', 'expired', 'correction']),
  note: z.string().trim().max(120).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Blood bank staff or admin login required.' }, { status: 403 });
  }

  const parsed = adjustSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid stock adjustment payload.' },
      { status: 400 }
    );
  }

  const { bank_id, blood_group, delta, reason, note } = parsed.data;

  if (user.role === 'bank' && user.bank_id !== bank_id) {
    return NextResponse.json(
      { error: 'Bank staff can only modify stock for their assigned blood bank.' },
      { status: 403 }
    );
  }

  const fullReason = note ? `${reason}: ${note}` : reason;

  const { data: updatedStock, error } = await admin.rpc('adjust_bank_stock', {
    p_bank_id: bank_id,
    p_blood_group: blood_group,
    p_delta: delta,
    p_reason: fullReason,
    p_actor_id: user.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  logger.info('bank.stock.adjusted', {
    bank_id,
    blood_group,
    delta,
    reason,
    actor_role: user.role,
  });

  return NextResponse.json({
    ok: true,
    stock: Array.isArray(updatedStock) ? updatedStock[0] : updatedStock,
  });
}
