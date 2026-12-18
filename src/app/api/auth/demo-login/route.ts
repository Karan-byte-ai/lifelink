import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const bodySchema = z.object({
  role: z.enum(['patient', 'donor', 'bank', 'admin']),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(`demo-login:${getClientIp(req.headers)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase credentials are not configured in .env.local.' },
      { status: 503 }
    );
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid demo role requested.' }, { status: 400 });
  }

  const spec = DEMO_ACCOUNTS.find((a) => a.role === parsed.data.role);
  if (!spec) {
    return NextResponse.json({ error: 'Demo account not found.' }, { status: 404 });
  }

  const admin = createAdminSupabaseClient();
  const serverClient = await createServerSupabaseClient();
  if (!admin || !serverClient) {
    return NextResponse.json({ error: 'Supabase client unavailable.' }, { status: 500 });
  }

  // Ensure demo auth user & public.users row exist (idempotent)
  const { data: userList } = await admin.auth.admin.listUsers({ perPage: 200 });
  let authUser = userList?.users.find((u) => u.email === spec.email);

  if (!authUser) {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: spec.email,
      password: spec.password,
      email_confirm: true,
      user_metadata: { name: spec.name },
    });
    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message ?? 'Failed to initialize demo auth account.' },
        { status: 500 }
      );
    }
    authUser = created.user;
  }

  let bankId: string | null = null;
  if (spec.role === 'bank') {
    const { data: kem } = await admin
      .from('blood_banks')
      .select('id')
      .eq('type', 'gov')
      .limit(1)
      .maybeSingle();
    bankId = kem?.id ?? null;
  }

  await admin.from('users').upsert(
    {
      id: authUser.id,
      role: spec.role,
      name: spec.name,
      phone: spec.phone,
      language: spec.role === 'donor' ? 'mr' : 'en',
      bank_id: bankId,
      is_demo: true,
    },
    { onConflict: 'id' }
  );

  if (spec.role === 'donor') {
    const { data: existingDonor } = await admin
      .from('donors')
      .select('id')
      .eq('user_id', authUser.id)
      .maybeSingle();

    if (!existingDonor) {
      const lastDate = new Date(Date.now() - 140 * 86400000).toISOString().split('T')[0];
      const { data: insertedDonor } = await admin
        .from('donors')
        .insert({
          user_id: authUser.id,
          blood_group: 'O+',
          age: 26,
          gender: 'female',
          weight: 56,
          lat: 19.0178,
          lng: 72.8478,
          approx_area: 'Dadar East, Mumbai',
          last_donation_date: lastDate,
          available: true,
          consent: true,
          response_count: 4,
          accepted_count: 3,
        })
        .select('id')
        .single();

      if (insertedDonor) {
        await admin.from('donation_history').insert({
          donor_id: insertedDonor.id,
          bank_name: 'KEM Hospital Blood Bank',
          donated_at: lastDate,
          units: 1,
          notes: 'Voluntary blood donation (Demo history)',
        });
      }
    }
  }

  let { error: signInError } = await serverClient.auth.signInWithPassword({
    email: spec.email,
    password: spec.password,
  });

  if (signInError) {
    // Ensure existing demo account has expected demo password & confirmed email
    await admin.auth.admin.updateUserById(authUser.id, {
      password: spec.password,
      email_confirm: true,
    });
    const retry = await serverClient.auth.signInWithPassword({
      email: spec.email,
      password: spec.password,
    });
    signInError = retry.error;
  }

  if (signInError) {
    return NextResponse.json({ error: signInError.message }, { status: 401 });
  }

  return NextResponse.json({
    ok: true,
    role: spec.role,
    name: spec.name,
    redirectTo: spec.redirectTo,
  });
}
