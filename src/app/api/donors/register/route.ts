import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { checkDonorEligibility } from '@/lib/blood';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  age: z.coerce.number().int().min(18, 'Minimum donor age is 18').max(65, 'Maximum donor age is 65'),
  gender: z.enum(['male', 'female', 'other']),
  weight: z.coerce.number().min(45, 'Minimum weight is 45 kg').max(250),
  blood_group: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  phone: z
    .string()
    .trim()
    .regex(/^(\+91[-\s]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  lat: z.coerce.number().min(18.85, 'Location must be within Mumbai').max(19.35),
  lng: z.coerce.number().min(72.72, 'Location must be within Mumbai').max(73.05),
  approx_area: z.string().trim().min(2).max(120),
  last_donation_date: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  consent: z.literal(true, {
    errorMap: () => ({ message: 'Consent is required to register as a donor.' }),
  }),
  email: z.string().trim().email().optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

  const parsed = registerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Validation failed',
        issues: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const {
    data: { user: sessionUser },
  } = await supabase.auth.getUser();

  let userId = sessionUser?.id ?? null;

  if (!userId) {
    if (!data.email || !data.password) {
      return NextResponse.json(
        { error: 'Please sign in or enter an email and password to create your donor account.' },
        { status: 401 }
      );
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.name },
    });

    if (createErr || !created.user) {
      const msg = createErr?.message ?? 'Unable to create account';
      if (msg.toLowerCase().includes('already')) {
        return NextResponse.json(
          { error: 'An account with this email already exists. Please sign in first.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    userId = created.user.id;
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });
    if (signInErr) {
      return NextResponse.json({ error: signInErr.message }, { status: 500 });
    }
  }

  // Preserve bank/admin roles if already assigned, otherwise set role='donor'
  const { data: existingUser } = await admin
    .from('users')
    .select('role')
    .eq('id', userId)
    .maybeSingle();

  const role =
    existingUser?.role === 'bank' || existingUser?.role === 'admin'
      ? existingUser.role
      : 'donor';

  const { error: userUpsertErr } = await admin.from('users').upsert(
    {
      id: userId,
      role,
      name: data.name,
      phone: data.phone,
    },
    { onConflict: 'id' }
  );

  if (userUpsertErr) {
    return NextResponse.json({ error: userUpsertErr.message }, { status: 500 });
  }

  const { data: donorRow, error: donorErr } = await admin
    .from('donors')
    .upsert(
      {
        user_id: userId,
        blood_group: data.blood_group,
        age: data.age,
        gender: data.gender,
        weight: data.weight,
        lat: data.lat,
        lng: data.lng,
        approx_area: data.approx_area,
        last_donation_date: data.last_donation_date,
        consent: data.consent,
        available: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single();

  if (donorErr || !donorRow) {
    return NextResponse.json(
      { error: donorErr?.message ?? 'Failed to save donor profile' },
      { status: 500 }
    );
  }

  // Record initial donation_history entry if last_donation_date provided and not yet recorded
  if (data.last_donation_date) {
    const { count: existingHist } = await admin
      .from('donation_history')
      .select('id', { count: 'exact', head: true })
      .eq('donor_id', donorRow.id)
      .eq('donated_at', data.last_donation_date);

    if (!existingHist || existingHist === 0) {
      await admin.from('donation_history').insert({
        donor_id: donorRow.id,
        bank_name: `${data.approx_area} Blood Centre (Self-reported)`,
        donated_at: data.last_donation_date,
        units: 1,
        notes: 'Last donation recorded during donor registration',
      });
    }
  }

  const eligibility = checkDonorEligibility({
    age: data.age,
    weight: data.weight,
    gender: data.gender,
    lastDonationDate: data.last_donation_date,
  });

  return NextResponse.json({
    ok: true,
    donor: donorRow,
    eligibility,
  });
}
