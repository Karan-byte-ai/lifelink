import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const syncSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(8).max(20).optional().nullable(),
  role: z.enum(['patient', 'donor']).default('patient'),
});

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const parsed = syncSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid profile details.', issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Never downgrade an existing bank/admin account via self-sync
  const { data: existing } = await admin
    .from('users')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const resolvedRole =
    existing?.role === 'bank' || existing?.role === 'admin'
      ? existing.role
      : parsed.data.role;

  const { error } = await admin.from('users').upsert(
    {
      id: user.id,
      name: parsed.data.name,
      phone: parsed.data.phone ?? null,
      role: resolvedRole,
    },
    { onConflict: 'id' }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, role: resolvedRole });
}
