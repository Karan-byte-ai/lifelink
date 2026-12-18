import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getSeedCampaigns } from '@/lib/mumbai-banks';

const createCampaignSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(400).optional(),
  date: z.string().trim().min(8),
  location_name: z.string().trim().min(2).max(140),
  address: z.string().trim().min(4).max(200),
  lat: z.coerce.number().min(18.85).max(19.35),
  lng: z.coerce.number().min(72.72).max(73.05),
  organiser: z.string().trim().min(2).max(140),
});

export async function GET() {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ campaigns: getSeedCampaigns() });
  }

  const { data, error } = await admin
    .from('campaigns')
    .select('*')
    .order('date', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ campaigns: data ?? [] });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured.' }, { status: 503 });
  }

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin login required to create campaigns.' }, { status: 403 });
  }

  const parsed = createCampaignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid campaign details.' },
      { status: 400 }
    );
  }

  const { data, error } = await admin
    .from('campaigns')
    .insert({
      ...parsed.data,
      description: parsed.data.description ?? null,
      created_by: user.id,
    })
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, campaign: data }, { status: 201 });
}
