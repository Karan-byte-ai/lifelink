import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { checkDonorEligibility } from '@/lib/blood';
import type { Gender } from '@/types/database';

const patchSchema = z.object({
  available: z.boolean().optional(),
  last_donation_date: z
    .string()
    .trim()
    .nullable()
    .optional(),
  approx_area: z.string().trim().min(2).max(120).optional(),
  lat: z.number().min(18.85).max(19.35).optional(),
  lng: z.number().min(72.72).max(73.05).optional(),
  log_donation: z
    .object({
      bank_name: z.string().trim().min(2).max(120),
      donated_at: z.string().trim().min(8),
      units: z.coerce.number().int().min(1).max(2).default(1),
      notes: z.string().trim().max(200).optional(),
    })
    .optional(),
});

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [{ data: userRow }, { data: donorRow }] = await Promise.all([
    admin.from('users').select('id, name, phone, role, language').eq('id', user.id).maybeSingle(),
    admin.from('donors').select('*').eq('user_id', user.id).maybeSingle(),
  ]);

  if (!donorRow) {
    return NextResponse.json({ user: userRow, donor: null, history: [], eligibility: null });
  }

  const { data: history } = await admin
    .from('donation_history')
    .select('id, bank_name, donated_at, units, notes, created_at')
    .eq('donor_id', donorRow.id)
    .order('donated_at', { ascending: false });

  const eligibility = checkDonorEligibility({
    age: donorRow.age,
    weight: donorRow.weight,
    gender: donorRow.gender as Gender,
    lastDonationDate: donorRow.last_donation_date,
  });

  return NextResponse.json({
    user: userRow,
    donor: donorRow,
    history: history ?? [],
    eligibility,
  });
}

export async function PATCH(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid update payload' },
      { status: 400 }
    );
  }

  const { data: existingDonor } = await admin
    .from('donors')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!existingDonor) {
    return NextResponse.json({ error: 'Donor profile not found' }, { status: 404 });
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof parsed.data.available === 'boolean') updates.available = parsed.data.available;
  if (parsed.data.last_donation_date !== undefined) {
    updates.last_donation_date = parsed.data.last_donation_date;
  }
  if (parsed.data.approx_area) updates.approx_area = parsed.data.approx_area;
  if (parsed.data.lat !== undefined) updates.lat = parsed.data.lat;
  if (parsed.data.lng !== undefined) updates.lng = parsed.data.lng;

  if (parsed.data.log_donation) {
    await admin.from('donation_history').insert({
      donor_id: existingDonor.id,
      bank_name: parsed.data.log_donation.bank_name,
      donated_at: parsed.data.log_donation.donated_at,
      units: parsed.data.log_donation.units,
      notes: parsed.data.log_donation.notes ?? 'Logged from Donor Dashboard',
    });

    if (
      !existingDonor.last_donation_date ||
      parsed.data.log_donation.donated_at > existingDonor.last_donation_date
    ) {
      updates.last_donation_date = parsed.data.log_donation.donated_at;
    }
  }

  const { data: updatedDonor, error: updErr } = await admin
    .from('donors')
    .update(updates)
    .eq('id', existingDonor.id)
    .select('*')
    .single();

  if (updErr || !updatedDonor) {
    return NextResponse.json(
      { error: updErr?.message ?? 'Failed to update donor profile' },
      { status: 500 }
    );
  }

  const { data: history } = await admin
    .from('donation_history')
    .select('id, bank_name, donated_at, units, notes, created_at')
    .eq('donor_id', updatedDonor.id)
    .order('donated_at', { ascending: false });

  const eligibility = checkDonorEligibility({
    age: updatedDonor.age,
    weight: updatedDonor.weight,
    gender: updatedDonor.gender as Gender,
    lastDonationDate: updatedDonor.last_donation_date,
  });

  return NextResponse.json({
    ok: true,
    donor: updatedDonor,
    history: history ?? [],
    eligibility,
  });
}
